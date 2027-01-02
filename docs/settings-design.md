# Settings editor review

Use [Home settings](cards.md#home-settings) for the tool directory and [the settings reference](settings.md)
for field names and validation. Run these checks with the [example homes](../config/README.md#folders).

## Find and edit

- Search for **power button**. Edit a room’s lights, go back and check that the query survives.
  Verify the same room switch on the map, room panel and Lights card. Include a light excluded from the group.
- Clear a numeric override. Confirm the field shows its default and the draft drops the override.
- Reorder rooms by dragging, by tapping two handles and by keyboard. Cancel a drag with Escape.
  Check that filtering hides the handles and clearing the filter restores the order.
- Start a floor in a home without a plan. In the townhouse, move a lamp, switch floors and undo.
  Check that keyboard users can move items without dragging.

## Review and recover

- Edit two devices, filter to one and review both changes. Switch tools and verify that the same draft
  survives. A live update must preserve the field, cursor and unsaved value.
- Follow a repair into replacement. Compare the effects of removing and replacing an entity, including
  references in other settings. Opening a picker or preview must never send a device command.
- Try invalid input, a concurrent edit and a refused save. Check error announcements, focus and draft
  recovery. Verify the [saved result](cards.md#save-and-recover) after reloading.
- Repeat the [menu checks](menu-design.md#navigation-and-access) with long translations and enlarged text.
