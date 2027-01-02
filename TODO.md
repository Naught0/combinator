# TODO

## Frontend

- [ ] Combo hiding? (to show only relevant ones for a second? solved by filter?)
- [ ] Create list-only view of moxfield user decks
- [ ] Implement combo list view
- [ ] Combo preview: a button on each combo that plays it out on a board, animated or stepped through by hand
  - Cards appear, disappear and move between zones (hand, battlefield, graveyard, exile, library, command zone)
  - Each step's text shows on screen as it happens
  - Ends on the combo's results
  - Open question: Commander Spellbook gives starting zones and results as data, but the steps only as text, so card movements have to be worked out from that text
  - Good first version: step through by hand, showing the starting board, then one step of text at a time with the cards it names highlighted, then the results. Zone movement and autoplay come later
