// 13.0 part В2: the obligatory update when the file on the server is damaged (see desktop-update-gate13.mjs).
process.env.VOXORA_GATE_CASE='bad';
await import('./desktop-update-gate13.mjs');
