import { NextResponse } from 'next/server';
import { ServiceTokens } from '@/src/backend/providers/container.provider';
import { ShipmentService } from '@/src/backend/services/shipment.service';
import { getAdminUserContext, handleServiceResult } from '@/src/backend/utils/route-helper.util';
import { createErrorResponse } from '@/src/backend/types/api-response.types';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const adminRes = await getAdminUserContext(request);
    if (!adminRes.success) {
      return handleServiceResult(adminRes);
    }

    const { id } = await params;
    const shipmentService = adminRes.value.scope.resolve<ShipmentService>(ServiceTokens.ShipmentService);

    // The `id` could be a shipment ID or an order ID: try the shipment first.
    const timelineRes = await shipmentService.getTrackingTimeline(id);
    if (timelineRes.success) {
      return handleServiceResult(timelineRes);
    }

    const orderShipmentRes = await shipmentService.getShipmentByOrderId(id);
    return handleServiceResult(orderShipmentRes);
  } catch (err: any) {
    console.error('[api/shipments/[id]] error:', err);
    return NextResponse.json(
      createErrorResponse('INTERNAL_SERVER_ERROR', 'An unexpected error occurred'),
      { status: 500 }
    );
  }
}