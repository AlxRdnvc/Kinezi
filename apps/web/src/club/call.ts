import { capture, playFrame } from "./relay.ts";
import type { Socket } from "socket.io-client";
import { incoming, voiceMembers, type VoiceMember, type VoiceSignal } from "@kinezi/protocol/lobby";

type Peer = {
  pc: RTCPeerConnection;
  audio: HTMLAudioElement;
  pending: Promise<void>;
  ice: RTCIceCandidateInit[];
  restarts: number;
  since: number;
  relay: boolean;
  next: number;
  requested: boolean;
  lastPacket: number;
  packets: number;
  polling: boolean;
  throughGraph: boolean;
};
export type Speaker = VoiceMember & { connected: boolean; speaking: boolean; relay: boolean };

export class Call {
  private context = new AudioContext();
  private output = this.context.createGain();
  private meters = new Map<string, AnalyserNode>();
  private peers = new Map<string, Peer>();
  private members: VoiceMember[] = [];
  private stream?: MediaStream;
  private timer = 0;
  private stopped = false;
  private joined = false;
  private socket: Socket;
  private id: string;
  private render: (members: Speaker[]) => void;
  private stopCapture?: () => void;
  private fail: (reason?: string) => void;
  constructor(
    socket: Socket,
    id: string,
    render: (members: Speaker[]) => void,
    fail: (reason?: string) => void,
  ) {
    this.socket = socket;
    this.id = id;
    this.render = render;
    this.fail = fail;
    this.output.connect(this.context.destination);
  }
  async join(tableId: string) {
    // Ask for capture in the original gesture even if iOS has suspended the output context.
    this.unlock();
    document.addEventListener("visibilitychange", this.unlock);
    window.addEventListener("click", this.unlock, true);
    if (!navigator.mediaDevices?.getUserMedia) throw Error("unsupported");
    if (this.stopped) return;
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      video: false,
    });
    if (this.stopped) {
      for (const t of stream.getTracks()) t.stop();
      return;
    }
    this.stream = stream;
    this.unlock();
    for (const track of stream.getTracks()) track.onended = this.error;
    this.meter(this.id, stream);
    this.socket
      .on("voice:members", this.roster)
      .on("voice:relay", this.activate)
      .on("voice:audio", this.play)
      .on("voice:limit", this.limit)
      .on("voice:signal", this.receive)
      .on("voice:end", this.error)
      .on("disconnect", this.error);
    this.joined = true;
    const reply = await this.socket
      .timeout(6000)
      .emitWithAck("voice:join", { tableId, fallback: true });
    if (reply !== true) throw Error(reply === "duplicate" ? "duplicate" : "DENIED");
    if (!this.stopped) this.timer = window.setInterval(this.update, 200);
  }
  unlock = () => {
    if (this.stopped || document.hidden) return;
    if (this.context.state !== "running") void this.context.resume().catch(() => {});
    for (const peer of this.peers.values()) {
      if (!peer.relay && peer.audio.srcObject && peer.audio.paused)
        void peer.audio.play().catch(() => {});
    }
  };
  private limit = () => this.fail("limit");
  private requestRelay(id: string) {
    const peer = this.peers.get(id);
    if (!peer || peer.relay || peer.requested || !this.socket.connected) return;
    peer.requested = true;
    this.socket.emit("voice:relay", id);
  }
  fallback() {
    this.unlock();
    for (const id of this.peers.keys()) this.requestRelay(id);
  }
  private activate = (id: string) => {
    const peer = this.peers.get(id);
    if (!peer || peer.relay || this.stopped || !this.stream) return;
    peer.relay = true;
    this.release(peer);
    this.meters.get(id)?.disconnect();
    const meter = this.context.createAnalyser();
    meter.fftSize = 512;
    meter.connect(this.output);
    this.meters.set(id, meter);
    if (!this.stopCapture)
      this.stopCapture = capture(this.context, this.stream, (frame) => {
        if (!this.stopped && this.socket.connected && [...this.peers.values()].some((p) => p.relay))
          this.socket.volatile.emit("voice:audio", frame);
      });
    this.update();
  };
  private play = (id: string, frame: unknown) => {
    const peer = this.peers.get(id),
      meter = this.meters.get(id);
    if (peer?.relay && meter && this.output.gain.value)
      peer.next = playFrame(this.context, meter, frame, peer.next);
  };
  private error = () => {
    if (!this.stopped) this.fail();
  };
  private meter(id: string, stream: MediaStream) {
    this.meters.get(id)?.disconnect();
    const node = this.context.createAnalyser();
    node.fftSize = 512;
    this.context.createMediaStreamSource(stream).connect(node);

    this.meters.set(id, node);
  }
  // A connected ICE pair alone says nothing about inbound voice packets.
  private inspect(id: string, p: Peer) {
    if (p.polling || p.relay || p.requested) return;
    p.polling = true;
    void p.pc
      .getStats()
      .then((stats) => {
        if (this.peers.get(id) !== p || p.relay) return;
        let received = 0;
        stats.forEach((s) => {
          if (s.type === "inbound-rtp" && (s.kind === "audio" || s.mediaType === "audio"))
            received += Number(s.packetsReceived) || 0;
        });
        if (received > p.packets) {
          p.lastPacket = performance.now();
          p.packets = received;
        }
        if (performance.now() - p.lastPacket > 8000) this.requestRelay(id);
      })
      .catch(() => {})
      .finally(() => {
        p.polling = false;
      });
  }
  private ticks = 0;
  private samples = new Float32Array(512);
  private previous = "";
  private update = () => {
    const inspect = ++this.ticks % 5 === 0;
    const list = this.members.map((m) => {
      const meter = this.meters.get(m.id);
      meter?.getFloatTimeDomainData(this.samples);
      const p = this.peers.get(m.id);
      const connected = m.id === this.id || !!p?.relay || p?.pc.connectionState === "connected";
      if (inspect && p && connected && !m.muted && this.output.gain.value) this.inspect(m.id, p);
      if (p && !connected && performance.now() - p.since > 8000) this.requestRelay(m.id);
      const speaking =
        !!meter && connected && !m.muted && this.samples.some((x) => Math.abs(x) > 0.04);
      return { ...m, connected, speaking, relay: !!p?.relay };
    });
    const value = JSON.stringify(list);
    if (value !== this.previous) {
      this.previous = value;
      this.render(list);
    }
  };
  private roster = (raw: unknown) => {
    const data = voiceMembers.safeParse(raw);
    if (!data.success || !data.data.some((m) => m.id === this.id)) return;
    this.members = data.data;
    for (const [id, p] of this.peers)
      if (!this.members.some((m) => m.id === id)) {
        this.peers.delete(id);
        this.release(p);
        this.meters.get(id)?.disconnect();
        this.meters.delete(id);
      }
    try {
      for (const m of this.members)
        if (m.id !== this.id && !this.peers.has(m.id)) this.connect(m.id);
      this.update();
    } catch {
      this.error();
    }
  };
  private send(to: string, signal: VoiceSignal) {
    if (!this.stopped && this.socket.connected) this.socket.emit("voice:signal", { to, signal });
  }
  private enqueue(id: string, p: Peer, work: () => Promise<void>) {
    p.pending = p.pending
      .then(async () => {
        if (this.peers.get(id) === p && !p.relay) await work();
      })
      .catch(() => {
        if (this.peers.get(id) === p) this.requestRelay(id);
      });
  }
  private release(peer: Peer) {
    peer.audio.pause();
    peer.audio.srcObject = null;
    peer.audio.remove();
    peer.pc.close();
  }
  private connect(id: string) {
    const pc = new RTCPeerConnection({ iceServers: [{ urls: "stun:stun.cloudflare.com:3478" }] });
    const peer: Peer = {
      pc,
      audio: new Audio(),
      pending: Promise.resolve(),
      ice: [],
      restarts: 0,
      since: performance.now(),
      relay: false,
      next: 0,
      requested: false,
      lastPacket: performance.now(),
      packets: 0,
      polling: false,
      throughGraph: false,
    };
    peer.audio.autoplay = true;
    peer.audio.setAttribute("playsinline", "");
    peer.audio.hidden = true;
    document.body.append(peer.audio);
    this.peers.set(id, peer);
    const offer = () =>
      this.enqueue(id, peer, async () => {
        const desc = await pc.createOffer({ iceRestart: peer.restarts > 0 });
        await pc.setLocalDescription(desc);
        this.send(id, { type: "offer", sdp: desc.sdp ?? "" });
      });
    pc.onicecandidate = ({ candidate }) => {
      if (candidate && this.peers.get(id) === peer)
        this.send(id, {
          candidate: candidate.candidate,
          sdpMid: candidate.sdpMid,
          sdpMLineIndex: candidate.sdpMLineIndex,
          usernameFragment: candidate.usernameFragment,
        });
    };
    pc.ontrack = ({ track }) => {
      if (peer.relay || this.peers.get(id) !== peer || track.kind !== "audio") return;
      const stream = new MediaStream([track]);
      this.meter(id, stream);
      peer.audio.muted = this.output.gain.value === 0;
      peer.audio.srcObject = stream;
      const route = () => {
        if (
          peer.relay ||
          peer.throughGraph ||
          this.peers.get(id) !== peer ||
          peer.audio.srcObject !== stream
        )
          return;
        peer.throughGraph = true;
        peer.audio.muted = true;
        this.meters.get(id)?.connect(this.output);
        this.unlock();
      };
      track.onended = () => {
        if (!peer.relay && this.peers.get(id) === peer) this.requestRelay(id);
      };
      void peer.audio.play().catch(() => {
        if (this.peers.get(id) !== peer || peer.audio.srcObject !== stream) return;
        route();
      });
      // Some mobile browsers leave play() pending without rejecting.
      window.setTimeout(() => {
        if (peer.audio.paused || peer.audio.currentTime === 0) route();
      }, 2500);
    };
    pc.onconnectionstatechange = () => {
      if (peer.relay || this.peers.get(id) !== peer) return;
      if (pc.connectionState === "failed" && this.id < id) {
        if (++peer.restarts <= 2) offer();
        else this.requestRelay(id);
      }
    };
    if (this.stream)
      for (const track of this.stream.getAudioTracks()) pc.addTrack(track, this.stream);
    // A stable offerer per pair prevents simultaneous offers.
    if (this.id < id) offer();
  }
  private receive = (raw: unknown) => {
    const data = incoming.safeParse(raw);
    if (!data.success) return;
    const { from, signal } = data.data;
    const peer = this.peers.get(from);
    if (!peer) return;
    const { pc } = peer;
    this.enqueue(from, peer, async () => {
      if ("candidate" in signal) {
        const ice = {
          candidate: signal.candidate,
          sdpMid: signal.sdpMid,
          sdpMLineIndex: signal.sdpMLineIndex,
          usernameFragment: signal.usernameFragment ?? null,
        };
        if (
          pc.remoteDescription &&
          (!ice.usernameFragment ||
            pc.remoteDescription.sdp.includes(`a=ice-ufrag:${ice.usernameFragment}`))
        )
          await pc.addIceCandidate(ice);
        else if (peer.ice.length < 24) peer.ice.push(ice);
        return;
      }
      const remoteOffers = from < this.id;
      if ((signal.type === "offer") !== remoteOffers) return;
      await pc.setRemoteDescription(signal);
      for (const ice of peer.ice.splice(0)) {
        if (!ice.usernameFragment || signal.sdp.includes(`a=ice-ufrag:${ice.usernameFragment}`))
          await pc.addIceCandidate(ice);
      }
      if (signal.type === "offer") {
        const desc = await pc.createAnswer();
        await pc.setLocalDescription(desc);
        this.send(from, { type: "answer", sdp: desc.sdp ?? "" });
      }
    });
  };
  status(muted: boolean, deafened: boolean) {
    for (const track of this.stream?.getAudioTracks() ?? []) track.enabled = !muted;
    for (const peer of this.peers.values()) peer.audio.muted = deafened || peer.throughGraph;
    this.output.gain.value = deafened ? 0 : 1;
    this.socket.emit("voice:status", { muted, deafened });
  }
  stop() {
    if (this.stopped) return;
    this.stopped = true;
    clearInterval(this.timer);
    document.removeEventListener("visibilitychange", this.unlock);
    window.removeEventListener("click", this.unlock, true);
    this.stopCapture?.();
    this.socket
      .off("voice:members", this.roster)
      .off("voice:relay", this.activate)
      .off("voice:audio", this.play)
      .off("voice:limit", this.limit)
      .off("voice:signal", this.receive)
      .off("voice:end", this.error)
      .off("disconnect", this.error);
    if (this.joined && this.socket.connected) this.socket.emit("voice:leave");
    for (const track of this.stream?.getTracks() ?? []) track.stop();
    for (const p of this.peers.values()) this.release(p);
    this.peers.clear();
    void this.context.close();
  }
}
