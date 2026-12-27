import type { viewFor } from "@kinezi/engine";

export type PlayerView = NonNullable<ReturnType<typeof viewFor>> & {
  photos?: (string | null)[] | undefined;
};
