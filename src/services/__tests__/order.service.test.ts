import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { request } from '@/lib/api';
import { OrderService } from '@/services/order.service';

jest.mock('@/lib/api', () => ({ request: jest.fn() }));

const mockRequest = jest.mocked(request);

describe('OrderService.prepareAndCheckout', () => {
  beforeEach(() => {
    mockRequest.mockReset();
    mockRequest.mockImplementation((async (path: string) => {
      if (path === '/cart') return { items: [{ id: '1', ticket_type_id: '9', quantity: 2 }] };
      if (path === '/cart/checkout') return { id: '77', order_number: 'ORD-1', total_formatted: 'Rp1' };
      return null;
    }) as typeof request);
  });

  it('mengosongkan keranjang, menahan kursi dulu, lalu set tiket berdiri dan checkout tanpa membayar', async () => {
    const order = await OrderService.prepareAndCheckout('tkn', {
      quantities: { '5': 2, '6': 0 },
      seatMapId: '3',
      seatIds: ['10', '11'],
    });

    const calls = mockRequest.mock.calls.map(([path, options]) => `${options?.method ?? 'GET'} ${path}`);
    expect(calls).toEqual([
      'GET /cart',
      'DELETE /cart/items/9',
      'POST /seat-maps/3/reservations',
      'PUT /cart/items',
      'POST /cart/checkout',
    ]);
    expect(mockRequest.mock.calls[3][1]?.body).toEqual({ ticket_type_id: '5', quantity: 2 });
    expect(order.id).toBe('77');
  });

  it('memakai isi keranjang dari pemanggil tanpa mengambil ulang', async () => {
    await OrderService.prepareAndCheckout('tkn', { quantities: { '5': 1 }, seatIds: [] }, [{ id: '1', ticket_type_id: '9', quantity: 1 }]);

    const calls = mockRequest.mock.calls.map(([path, options]) => `${options?.method ?? 'GET'} ${path}`);
    expect(calls).toEqual(['DELETE /cart/items/9', 'PUT /cart/items', 'POST /cart/checkout']);
  });
});
