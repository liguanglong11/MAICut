export type EnhanceResult = {
  assetId: string;
  ok: boolean;
  newAssetId?: string;
  src?: string;
  metrics?: any;
  warnings?: string[];
  error?: string;
};

export type EnhanceJob = {
  id: string;
  docId: string;
  status: 'queued' | 'processing' | 'done' | 'failed' | 'canceled';
  total: number;
  done: number;
  failed: number;
  current?: string;
  version?: number;
  ops: string[];
  replace: boolean;
  assetIds: string[];
  results: EnhanceResult[];
  error?: string;
  canceled?: boolean;
  createdAt: string;
  startedAt?: string;
  doneAt?: string;
};
