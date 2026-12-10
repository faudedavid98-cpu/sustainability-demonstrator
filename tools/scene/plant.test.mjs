// Contract test for the 3D model (AP7): names, extras, positions, budget.
// Skipped when the LFS files are not checked out (CI checkout without LFS).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkPlant, isLfsPointer, paths } from './check-plant.mjs';

const lfsMissing = isLfsPointer(paths.model) || isLfsPointer(paths.template);

test('plant.glb keeps all named groups of the template and stays in budget', { skip: lfsMissing && 'Git LFS files not checked out' }, async () => {
  const { errors } = await checkPlant();
  assert.deepEqual(errors, []);
});
