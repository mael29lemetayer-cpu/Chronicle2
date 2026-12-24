# Chronicle: mindmap declutter and relation designer

Send Part 1, check it in the preview, then send Part 2.

---

## Part 1: mindmap

**Rules**
- Make targeted edits. Do not regenerate whole files and do not add dependencies.
- Do not touch `src/engine/*`. `npm run lint` and the existing tests must still pass.
- These already exist and work, so reuse them: `components/EntryCombobox.tsx`, `hooks/useMapViewport.ts`, `hooks/usePersistentState.ts`, the collapsible top bar (`chromeHidden` in App.tsx) and the `compact` prop of MindmapView.

**Problem:** with the demo story (163 entries), the default map is an unreadable cloud at about 30% zoom. All edits below are in `components/MindmapView.tsx`.

1. **Open focused, not on everything.** On first open, focus the entry with the most connections, 1 hop, radial. The X in the search box still shows the whole map.
2. **Remember the view per story** with `usePersistentState` (key `chronicle.map.<storyId>`): layout, focus, hops, cluster, toggles, and the HIDDEN kind and relation ids (store hidden ones, so new kinds and relations show by default). Opening the map from an entry still overrides the saved focus.
3. **Labels at a constant screen size** (`11 / camera.zoom` px). Today they are drawn in world units and become about 4 px when zoomed out.
4. **Whole map:**
   - Hide unlinked entries by default (49 of 163) and show a chip "49 unlinked hidden · Show".
   - Node radius grows with the number of connections.
   - Always label the 12 most connected. Show other labels from zoom 0.7, skipping any that would overlap a label of a better-connected node.
   - Edges at about 18% opacity, full opacity only for the hovered or selected node.
5. **2 and 3 hops:** place each outer node in the angular sector of its parent. Label the outer ring only on hover when there are more than 40 nodes.
6. **Clusters:** draw only members, inside their bubbles (add a "Show others" toggle). Draw edges only for the hovered or selected group. Group names at constant screen size. Fit everything after layout.
7. **By Kind:** order nodes inside each column by the average position of their neighbours, to reduce crossings.
8. **Panels never push the canvas.** View & Filters, Path and the group list float over it (scrollable, max 60% of its height), only one open at a time, Esc closes.
9. **One-row toolbar:** rename Force / Radial / By Kind to "Whole map / Around one / Columns". "Whole map" also clears the focus. Move Re-layout and PNG into a "⋯" menu. Remove the separate "Reset" button. Under 640 px keep only search and an "Options" button.
10. **Path finder:** replace "Filter list" and the two long selects with two `EntryCombobox` fields.
11. Redraw the canvas when the theme changes.

**Check before finishing:** at 1366×768 and 390×844, opening the map shows readable names without zooming; opening any panel does not resize the canvas; leaving the map and coming back keeps the view.

---

## Part 2: Studio → Relations

Same rules. All edits are in `components/SettingsDesignersView.tsx` (relations tab only).

**Problem:** "How Kinds Connect" repeats the relation list below it, mixes in field links without explaining them, and users don't understand it.

1. **Delete the "How Kinds Connect" section**, including the two kind selects and "+ Connect Kinds".
2. **One list**, each row a sentence: `Character · walks · Sequence Type — 28 links` (`↔` when mutual, "Anything" when no kind is restricted).
3. Under the list, a collapsed group **"Links created by fields"** with the line: "A field inside a kind that points to another entry, such as Faction → Base → Location. Edit it in Kinds."
4. **Short form** for New and Edit: From (kinds), relation name, To (kinds), a "One-way / Mutual" switch, the reverse name (one-way only), color. Below it, a live preview using real entries of the story: "Klein walks Seer" / "Seer walked by Klein".
5. Everything else goes under **"More options"**. Formula phrases, capture button label and sheet headings are derived from the name until the user edits them.
6. **Fix:** `startNewRelation` pre-fills "related to", which is already a phrase of "family of", so a new form opens with a conflict warning. Start with empty names and placeholders, and require a name before saving.
7. On New or Edit, scroll the form into view and focus the name field. Add "Cancel" and keep Save visible at the bottom of the form.
8. Under 1024 px the form replaces the list, with a back button.
