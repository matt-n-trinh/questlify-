import { appIcon } from "@/lib/appIcon";

export const size = {width:180,height:180};
export const contentType = "image/png";
export default function Icon() {
  return appIcon(size.width);
}
