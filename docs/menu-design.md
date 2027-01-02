# Home health and Settings review

Use the [card guide](cards.md#home-health) for current behaviour and the [test workflow](development.md#tests)
for fixtures and browser checks. Exercise the map window and standalone cards.

## Home health

- Try an empty report, one group, all four groups and late results. Check the heart count and the initial group.
- Open two findings. Refresh the report and check focus, expanded rows and history links. Show failed
  history or trace requests separately from a clean report.
- Check a powered-off appliance and an unavailable one. Show only the evidence for each state.
- As an administrator, ignore a low battery, undo it and restore an older ignored finding. Verify that an
  outage on the same device still appears. Test a refused write and a viewer without administrator rights.

## Navigation and access

- Open [Settings](cards.md#home-settings) from the heart and directly at `/home-cards`. Verify recovery when
  invalid settings prevent the map from rendering. Check permissions again if the account changes mid-edit.
- Use Back and Escape from a nested tool. Restore focus to the control that opened it. Check that closing
  the map window leaves Home Assistant navigation intact.
- Check long names and entity IDs at 320 CSS pixels, in short landscape and at 400% zoom. Keep actions
  reachable above the keyboard. Give each action its own labelled target outside any disclosure button.
- Verify [editor behaviour](settings-design.md) and [accessibility on a device](development.md#accessibility-on-a-device).
