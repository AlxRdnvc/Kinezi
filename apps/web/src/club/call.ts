import type { Socket } from "socket.io-client";
import { incoming, voiceMembers, type VoiceMember, type VoiceSignal } from "@kinezi/protocol/lobby";

type Peer = {
  pc: RTCPeerConnection;
  audio: HTMLAudioElement;
  pending: Promise<void>;
  ice: RTCIceCandidateInit[];
  restarts: number;
};
export type Speaker = VoiceMember & { connected: boolean; speaking: boolean };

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
  private fail: () => void;
  constructor(socket: Socket, id: string, render: (members: Speaker[]) => void, fail: () => void) {
    this.socket = socket;
    this.id = id;
    this.render = render;
    this.fail = fail;
    this.output.connect(this.context.destination);
  }
  async join(tableId: string) {
    await this.context.resume();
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
    for (const track of stream.getTracks()) track.onended = this.error;
    this.meter(this.id, stream);
    this.socket
      .on("voice:members", this.roster)
      .on("voice:signal", this.receive)
      .on("voice:end", this.error)
      .on("disconnect", this.error);
    this.joined = true;
    if (!(await this.socket.timeout(6000).emitWithAck("voice:join", { tableId })))
      throw Error("DENIED");
    if (!this.stopped) this.timer = window.setInterval(this.update, 200);
  }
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
  private samples = new Float32Array(512);
  private previous = "";
  private update = () => {
    const list = this.members.map((m) => {
      const meter = this.meters.get(m.id);
      meter?.getFloatTimeDomainData(this.samples);
      const connected =
        m.id === this.id || this.peers.get(m.id)?.pc.connectionState === "connected";
      const speaking =
        !!meter && connected && !m.muted && this.samples.some((x) => Math.abs(x) > 0.04);
      return { ...m, connected, speaking };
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
        if (this.peers.get(id) === p) await work();
      })
      .catch(() => {
        if (this.peers.get(id) === p) this.error();
      });
  }
  private release(peer: Peer) {
    peer.audio.pause();
    peer.audio.srcObject = null;
    peer.pc.close();
  }
  private connect(id: string) {
    const pc = new RTCPeerConnection({ iceServers: [{ urls: "stun:stun.cloudflare.com:3478" }] });
    const peer: Peer = { pc, audio: new Audio(), pending: Promise.resolve(), ice: [], restarts: 0 };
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
      if (this.peers.get(id) !== peer || track.kind !== "audio") return;
      const stream = new MediaStream([track]);
      this.meter(id, stream);
      peer.audio.muted = this.output.gain.value === 0;
      peer.audio.srcObject = stream;
      void peer.audio.play().catch(() => {
        if (this.peers.get(id) !== peer || peer.audio.srcObject !== stream) return;
        // Use the gesture-unlocked context if media autoplay is blocked.
        peer.audio.srcObject = null;
        this.meters.get(id)?.connect(this.output);
        void this.context.resume().catch(this.error);
      });
    };
    pc.onconnectionstatechange = () => {
      if (this.peers.get(id) !== peer) return;
      if (pc.connectionState === "failed" && this.id < id) {
        if (++peer.restarts <= 2) offer();
        else this.error();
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
    for (const peer of this.peers.values()) peer.audio.muted = deafened;
    this.output.gain.value = deafened ? 0 : 1;
    this.socket.emit("voice:status", { muted, deafened });
  }
  stop() {
    if (this.stopped) return;
    this.stopped = true;
    clearInterval(this.timer);
    this.socket
      .off("voice:members", this.roster)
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
