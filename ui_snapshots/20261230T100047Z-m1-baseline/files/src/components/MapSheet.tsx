// @gorhom/bottom-sheet's BottomSheet, placed by the screen layout (fix pass 7 §3): full width on
// a phone, the left panel on a landscape phone, tablet or desktop. Same props and ref as
// BottomSheet; only its horizontal placement is added.
//
// Accessibility (found in the fix pass 10 §6 recording): bottom-sheet v5 marks its content
// container `accessible` by default. On iOS that makes the whole sheet ONE element labelled
// "Bottom Sheet" and hides every row inside it -- VoiceOver couldn't reach "Current voice" in the
// Sound sheet (nor any other sheet's buttons), and neither could the UI tests. Every sheet goes
// through here, so the rows are exposed again unless a caller asks otherwise.
import React, { forwardRef } from "react";
import BottomSheet, { type BottomSheetProps } from "@gorhom/bottom-sheet";
import { useSheetPanelStyle } from "@/layout/LayoutContext";

export const MapSheet = forwardRef<BottomSheet, BottomSheetProps>(function MapSheet(props, ref) {
  const panel = useSheetPanelStyle();
  return <BottomSheet ref={ref} {...props} accessible={props.accessible ?? false} style={[props.style, panel]} />;
});
