import { describe, expect, it } from 'vitest';
import { describeTaskProviderContract } from '../../../test/provider-contracts.js';
import { FakeTaskProvider } from './fake-task-provider.js';

describeTaskProviderContract('fake', () => new FakeTaskProvider());

describe('FakeTaskProvider', () => {
  it('gives the same seed to every instance and does not leak state between them', async () => {
    const a = new FakeTaskProvider();
    const before = await a.listTasks();
    await a.addTask('Só da instância A');
    expect(await new FakeTaskProvider().listTasks()).toEqual(before);
  });

  it('returns copies, so callers cannot mutate the store', async () => {
    const provider = new FakeTaskProvider();
    (await provider.listTasks())[0]!.title = 'mudou';
    expect((await provider.listTasks())[0]!.title).not.toBe('mudou');
  });
});
