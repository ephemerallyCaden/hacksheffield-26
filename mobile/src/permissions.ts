/** react-native's PermissionsAndroid result for one permission; this module doesn't import react-native, so it runs under Node. */
type PermissionStatus = "granted" | "denied" | "never_ask_again";

/** The line the app shows after asking for camera and location access. Either location permission counts. */
export function describePermissions(statuses: {
  camera: PermissionStatus;
  fineLocation: PermissionStatus;
  coarseLocation: PermissionStatus;
}): string {
  const access = (granted: boolean) => (granted ? "granted" : "unavailable");
  const location = statuses.fineLocation === "granted" || statuses.coarseLocation === "granted";
  return `Camera access ${access(statuses.camera === "granted")}. Location access ${access(location)}.`;
}
