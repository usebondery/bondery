import { formatPlaceLabel } from "@bondery/helpers/address";
import type {
  AddressesWithoutPinResponse,
  AddressWithoutPin,
  SetAddressPinRequest,
} from "@bondery/schemas";
import type { AvatarTransformQuery } from "@bondery/schemas/http";
import { buildPaginationMeta } from "../../../lib/data/pagination.js";
import { extractAvatarOptions } from "../../../lib/data/select-fragments.js";
import { withSyncedWrite } from "../../../lib/sync/synced-write.js";
import { toContactPreview } from "../../../services/contacts/queries-shared.js";
import { type DomainContext, DomainError } from "../../_shared/context.js";
import { domainDb } from "../../_shared/domain-db.js";
import { lockPeople, putAddressOnMap } from "./put-on-map.js";

function addressNotFound(): DomainError {
  return new DomainError("Address not found", 404, "not_found");
}

/** The addresses that the map service does not know, or the ones the user keeps without a pin. */
export async function listAddressesWithoutPin(
  ctx: DomainContext,
  query: AvatarTransformQuery & { kept: boolean; limit: number; offset: number },
): Promise<AddressesWithoutPinResponse> {
  const db = domainDb(ctx);
  const { kept, limit, offset } = query;
  const where = { status: kept ? "kept" : "not_found", userId: ctx.user.id } as const;
  const [rows, totalCount] = await Promise.all([
    db.addressGeocodeQueue.findMany({
      orderBy: [{ createdAt: "desc" }, { addressId: "desc" }],
      select: {
        address: {
          select: {
            id: true,
            person: {
              select: {
                avatarUpdatedAt: true,
                firstName: true,
                hasAvatar: true,
                id: true,
                lastName: true,
              },
            },
            value: true,
          },
        },
      },
      skip: offset,
      take: limit,
      where,
    }),
    db.addressGeocodeQueue.count({ where }),
  ]);

  const avatarOptions = extractAvatarOptions(query);
  const addresses = rows.map(
    ({ address }): AddressWithoutPin => ({
      contact: toContactPreview(ctx.user.id, address.person, avatarOptions),
      id: address.id,
      value: address.value,
    }),
  );
  return {
    addresses,
    pagination: buildPaginationMeta({
      itemCount: addresses.length,
      limit,
      offset,
      sort: "createdAtDesc",
      totalCount,
    }),
  };
}

/** Keeps an address without a pin, or takes that decision back. */
export async function setAddressKept(
  ctx: DomainContext,
  addressId: string,
  isKept: boolean,
): Promise<{ success: true }> {
  const { count } = await domainDb(ctx).addressGeocodeQueue.updateMany({
    data: { status: isKept ? "kept" : "not_found" },
    where: { addressId, status: { in: ["kept", "not_found"] }, userId: ctx.user.id },
  });
  if (count === 0) {
    throw addressNotFound();
  }
  return { success: true };
}

/** Puts an address at the place that the user chose. The text of the address does not change. */
export async function setAddressPin(
  ctx: DomainContext,
  addressId: string,
  place: SetAddressPinRequest,
): Promise<{ success: true }> {
  await withSyncedWrite(ctx, async (sw) => {
    const where = { id: addressId, userId: sw.userId };
    const owner = await sw.db.peopleAddress.findFirst({ select: { personId: true }, where });
    if (!owner) {
      throw addressNotFound();
    }
    await lockPeople(sw, [owner.personId]);
    const address = await sw.db.peopleAddress.findFirst({
      select: {
        addressCountry: true,
        addressCountryCode: true,
        addressState: true,
        id: true,
        personId: true,
        timezone: true,
      },
      where,
    });
    if (!address) {
      throw addressNotFound();
    }

    await putAddressOnMap(sw, address, {
      country: place.addressCountry,
      countryCode: place.addressCountryCode,
      granularity: place.addressGranularity,
      latitude: place.latitude,
      locationLabel: formatPlaceLabel({
        city: place.addressCity,
        countryCode: place.addressCountryCode,
        state: place.addressState,
      }),
      longitude: place.longitude,
      state: place.addressState,
      timezone: place.timezone,
    });
    // `found`, not deleted: the address still counts for the progress of its run.
    await sw.db.addressGeocodeQueue.updateMany({
      data: { failedAt: null, finishedAt: new Date(), status: "found" },
      where: { addressId, userId: sw.userId },
    });
  });
  return { success: true };
}
