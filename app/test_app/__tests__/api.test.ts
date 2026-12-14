import { getTags } from '@/lib/api';

const originalFetch = global.fetch;

function mockFetch(impl: () => Promise<any>) {
  global.fetch = jest.fn(impl) as unknown as typeof global.fetch;
}

afterEach(() => {
  global.fetch = originalFetch;
  jest.restoreAllMocks();
});

describe('getTags', () => {
  it('returns [] when the API responds with a non-2xx status', async () => {
    mockFetch(async () => ({ ok: false, status: 503, statusText: 'Service Unavailable' }));
    await expect(getTags()).resolves.toEqual([]);
  });

  it('returns [] when the network call throws', async () => {
    mockFetch(async () => {
      throw new Error('ECONNREFUSED');
    });
    await expect(getTags()).resolves.toEqual([]);
  });

  it('returns the payload when the API responds ok', async () => {
    const rows = [{ post_tag_id: 1, post_tag_text: 'test', use_count: 2 }];
    mockFetch(async () => ({ ok: true, status: 200, statusText: 'OK', json: async () => rows }));
    await expect(getTags()).resolves.toEqual(rows);
  });
});
