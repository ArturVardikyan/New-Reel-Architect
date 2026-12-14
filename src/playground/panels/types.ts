import type { DeepPartial, ReelEngine, ReelEngineConfig } from '@engine/index';

export interface PanelProps {
  readonly config: ReelEngineConfig;
  readonly update: (patch: DeepPartial<ReelEngineConfig>) => void;
  readonly engine: ReelEngine | null;
}
