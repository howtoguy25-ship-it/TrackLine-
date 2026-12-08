// Release gate §3 / §6: Vehicle check (the paid REV check) is offered only once it's on sale --
// every provider keyed on the server and the purchase set up -- or to the owner and development
// builds, to test it. Before, only the menu row checked this; the Dashcam's "Run REV check" and
// Vehicle history's buttons led every driver into a purchase that couldn't complete yet.
import { useEffect, useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { isOwnerEmail } from "@/config/admin";
import { getVehicleCheckInfo } from "@/services/vehicleCheck";
import { useFeature } from "@/remote/useAppConfig";

/** Pure rule: the dashboard flag on, and on sale (or the owner / a development build). */
export function vehicleCheckAvailable(o: { flagOn: boolean; onSale: boolean; owner: boolean; dev: boolean }): boolean {
  return o.flagOn && (o.onSale || o.owner || o.dev);
}

export function useVehicleCheckAvailable(): boolean {
  const { user } = useAuth();
  const flagOn = useFeature("vehicleCheck");
  const [onSale, setOnSale] = useState(false);
  useEffect(() => {
    let cancelled = false;
    getVehicleCheckInfo()
      .then((i) => !cancelled && setOnSale(i.available))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);
  return vehicleCheckAvailable({ flagOn, onSale, owner: isOwnerEmail(user?.email), dev: __DEV__ });
}
