const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Whether `value` is a valid `X-Device-Id`: a UUID in 8-4-4-4-12 hex form, any case. */
export function isDeviceId(value: string): boolean {
  return UUID.test(value);
}
