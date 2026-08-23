import { prisma } from "@/lib/db";
import { isProviderConfigured } from "@/lib/settings/settings-service";
import { uploadMediaFromUrl } from "@/lib/integrations/whatsapp-client";

export type MediaReuploadJob = {
  vehicleId?: string;
};

export async function processMediaReupload(
  data: MediaReuploadJob,
): Promise<Record<string, unknown>> {
  if (!data.vehicleId) {
    const refreshBefore = new Date(Date.now() - 25 * 24 * 60 * 60 * 1000);
    const vehicles = await prisma.vehicle.findMany({
      where: {
        active: true,
        OR: [{ photoUrls: { isEmpty: false } }, { videoUrls: { isEmpty: false } }],
        AND: { OR: [{ mediaUploadedAt: null }, { mediaUploadedAt: { lt: refreshBefore } }] },
      },
      select: { id: true },
      take: 100,
    });
    const results = [];
    for (const vehicle of vehicles) {
      results.push(await processMediaReupload({ vehicleId: vehicle.id }));
    }
    return { refreshed: results.length };
  }
  const vehicle = await prisma.vehicle.findUnique({
    where: { id: data.vehicleId },
  });
  if (!vehicle) {
    return { skipped: true, reason: "missing_vehicle" };
  }
  if (vehicle.photoUrls.length === 0 && vehicle.videoUrls.length === 0) {
    return { skipped: true, reason: "no_media_urls" };
  }

  const whatsappReady = await isProviderConfigured("whatsapp");
  if (!whatsappReady) {
    return {
      skipped: true,
      reason: "whatsapp_not_configured",
      note: "Media stays in storage until WhatsApp credentials are added, then re-run media upload.",
    };
  }

  const mediaIds: string[] = [];
  for (const url of vehicle.photoUrls) {
    const mime = mimeFromUrl(url);
    const id = await uploadMediaFromUrl(url, mime);
    mediaIds.push(id);
  }

  const videoMediaIds: string[] = [];
  for (const url of vehicle.videoUrls) {
    const mime = videoMimeFromUrl(url);
    const id = await uploadMediaFromUrl(url, mime);
    videoMediaIds.push(id);
  }

  await prisma.vehicle.update({
    where: { id: vehicle.id },
    data: { mediaIds, videoMediaIds, mediaUploadedAt: new Date() },
  });
  return { mediaIds, videoMediaIds };
}

function mimeFromUrl(url: string): string {
  try {
    const pathname = new URL(url).pathname.toLowerCase();
    if (pathname.endsWith(".png")) return "image/png";
    if (pathname.endsWith(".webp")) return "image/webp";
  } catch {
    const lower = url.toLowerCase();
    if (lower.includes(".png")) return "image/png";
    if (lower.includes(".webp")) return "image/webp";
  }
  return "image/jpeg";
}

function videoMimeFromUrl(url: string): string {
  try {
    const pathname = new URL(url).pathname.toLowerCase();
    if (pathname.endsWith(".3gp") || pathname.endsWith(".3gpp")) return "video/3gpp";
  } catch {
    const lower = url.toLowerCase();
    if (lower.includes(".3gp")) return "video/3gpp";
  }
  return "video/mp4";
}
