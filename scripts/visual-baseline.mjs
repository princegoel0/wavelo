export function validateVisualBaseline(data, loaders) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error('Visual baselines must be a JSON object.');
  }
  const expectedIds = new Set(loaders.map((loader) => loader.id));
  const baselineIds = Object.keys(data);
  const missingIds = [...expectedIds].filter((id) => !(id in data));
  const extraIds = baselineIds.filter((id) => !expectedIds.has(id));
  if (missingIds.length || extraIds.length) {
    throw new Error(`Visual baseline registry mismatch. Missing: ${missingIds.join(', ') || 'none'}. Extra: ${extraIds.join(', ') || 'none'}.`);
  }
  for (const loader of loaders) {
    const baseline = data[loader.id];
    if (
      !baseline || baseline.id !== loader.id || baseline.category !== loader.category || baseline.dimension !== loader.dimension ||
      !Number.isInteger(baseline.size) || baseline.size <= 0 || !/^[a-f0-9]{64}$/.test(baseline.hash)
    ) {
      throw new Error(`Visual baseline record is invalid for ${loader.id}; regenerate it intentionally.`);
    }
  }
}
