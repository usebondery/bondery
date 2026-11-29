import { API_ROUTES, BONDERY_STEP_UP_HEADER } from "@bondery/helpers/globals/paths";
import type {
  CarddavDevice,
  CarddavDeviceCredentialsResponse,
  CarddavDeviceResponse,
  CarddavSettings,
  CarddavSettingsResponse,
  CreateCarddavDeviceInput,
  UpdateCarddavDeviceInput,
} from "@bondery/schemas";
import { clientApiJson } from "@/lib/api/client";

const CARDDAV_API_PATH = API_ROUTES.ME_CARDDAV;

function stepUpHeaders(stepUpToken: string): Record<string, string> {
  return { [BONDERY_STEP_UP_HEADER]: stepUpToken };
}

export async function getCarddavSettings(): Promise<CarddavSettings> {
  const raw = await clientApiJson<CarddavSettingsResponse>(CARDDAV_API_PATH);
  return raw.carddav;
}

/** The response holds the device password. Callers must not cache or log it. */
export async function createCarddavDevice(
  body: CreateCarddavDeviceInput,
  stepUpToken: string,
): Promise<CarddavDeviceCredentialsResponse> {
  return clientApiJson<CarddavDeviceCredentialsResponse>(
    `${CARDDAV_API_PATH}/devices`,
    {
      body: JSON.stringify(body),
      headers: { "Content-Type": "application/json", ...stepUpHeaders(stepUpToken) },
      method: "POST",
    },
    // The API refuses an Idempotency-Key here: the response holds the device password.
    { idempotency: false },
  );
}

export async function renameCarddavDevice(
  id: string,
  patch: UpdateCarddavDeviceInput,
): Promise<CarddavDevice> {
  const raw = await clientApiJson<CarddavDeviceResponse>(`${CARDDAV_API_PATH}/devices/${id}`, {
    body: JSON.stringify(patch),
    headers: { "Content-Type": "application/json" },
    method: "PATCH",
  });
  return raw.device;
}

/** The response holds the new device password. Callers must not cache or log it. */
export async function rotateCarddavDevice(
  id: string,
  stepUpToken: string,
): Promise<CarddavDeviceCredentialsResponse> {
  return clientApiJson<CarddavDeviceCredentialsResponse>(
    `${CARDDAV_API_PATH}/devices/${id}/rotate`,
    { headers: stepUpHeaders(stepUpToken), method: "POST" },
    // The API refuses an Idempotency-Key here: the response holds the device password.
    { idempotency: false },
  );
}

export async function deleteCarddavDevice(id: string, stepUpToken: string): Promise<void> {
  await clientApiJson(`${CARDDAV_API_PATH}/devices/${id}`, {
    headers: stepUpHeaders(stepUpToken),
    method: "DELETE",
  });
}

export async function resumeCarddavDevice(id: string): Promise<CarddavDevice> {
  const raw = await clientApiJson<CarddavDeviceResponse>(
    `${CARDDAV_API_PATH}/devices/${id}/resume`,
    { method: "POST" },
  );
  return raw.device;
}

export async function disconnectAllCarddavDevices(stepUpToken: string): Promise<void> {
  await clientApiJson(CARDDAV_API_PATH, {
    headers: stepUpHeaders(stepUpToken),
    method: "DELETE",
  });
}
