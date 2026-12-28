# KINEZI rules

**Updated, 2026-12-27.** These rules govern play. Use the owner's current instructions, the v2 handoff, section 2 of the [confirmed specification](original/PROJECT_SPEC.md) and the [owner's answers](original/Odgovori%20na%20neka%20pitanja.txt) to resolve discrepancies. The prototype is a practice game. The owner confirmed random first dealer and manual Next deal. The owner confirmed that when exactly one player is offline, both remaining players must agree to abandon the unfinished match without a winner. Disconnects alone never end a match. A seated player can instead explicitly quit, confirming that the active match ends for all three without a winner. After deal nine, all three must accept a rematch within 60 seconds of completion. Leaving the finished table cancels the offer for everyone. Preserve completed results.

## Match and seats

Exactly three players occupy fixed seats for nine deals. Play proceeds counter-clockwise. With your seat at the bottom, the next player is upper right, then upper left, then you. Choose the first dealer randomly at the start of each match. The dealer marker advances one seat counter-clockwise after each deal, so everyone deals three times. It has no effect on cards, turns, scoring or who opens. The scoreboard groups deals 1–3, 4–6 and 7–9. No rule or total resets at a group boundary. Show cumulative penalties on each completed row, replacing the winner’s cell with a star while carrying that total forward. Separate groups with lines and show a numeric totals footer only after deal nine.

For every deal the server securely shuffles one complete deck of 48 different cards. Deal all cards, 16 per player. Hands are private. No threes, jokers, wild cards or leftover pile. Rank takes precedence over suit. In ascending order the ranks are **4 5 6 7 8 9 10 J Q K A 2** and suits are **♥ Hearts < ♦ Diamonds < ♠ Spades < ♣ Clubs**. The extremes are 4♥ and 2♣.

- **Deal 1 only.** Whoever holds 4♥ leads and must include it in the very first play. Any legal shape containing it works, including a full house with 4♥ in either part or a hearts straight flush.
- **Deals 2 through 9.** The previous deal winner leads with any valid play. Holding 4♥ confers no obligation.
- **Later tricks in any deal.** The last successful player before two passes leads freely, even with a weaker combination than the one that closed the trick.

## Plays and responses

Only the player on turn may act. A play contains distinct cards currently in that player's hand. Order of selection is irrelevant. A leader must play. A responder may pass or play **the same number of cards, strictly stronger**. At sizes one to four, the category must match. At size five, compare category first, **Kenta < Full house < Straight flush**, then strength within that category. Equal strength never beats a play.

| Cards | Name | Required shape | Strength in priority order |
| --- | --- | --- | --- |
| 1 | Single | One card | Rank, then suit |
| 2 | Pair | Same rank | Rank, then strongest suit in the pair |
| 3 | Triple | Three of one rank | Rank only |
| 4 | Poker | Four of one rank | Rank only. Only a higher Poker can beat it |
| 5 | Kenta | Five consecutive ranks in more than one suit, no 2 | Highest rank, then suit of that highest card |
| 5 | Full house | Triple plus a pair of a different rank | Triple rank only |
| 5 | Straight flush (Fleška) | Five consecutive ranks of one suit, no 2 | Highest rank, then suit of that card |

The seven Kenta sequences are `4–8`, `5–9`, `6–10`, `7–J`, `8–Q`, `9–K` and `10–A` with all intermediate ranks. No wraparound. A same-suit run is a straight flush. Five cards of one suit without a run are invalid, including 4♣ 8♣ 9♣ K♣ 2♣. Neither type of run can contain a 2. A full house can use 2s as the pair or the triple.

Reject all other shapes, including two pairs, two pairs plus a kicker, triple plus an extra card, Poker plus a kicker, broken runs of any suit, short or long straights, empty plays and six or more cards. Reject malformed or duplicate IDs even if the apparent shape looks valid. Passing is a separate action.

### Comparison examples for tests

- 8♣ beats 8♠. 2♥ beats A♣. The pair 5♥ 5♣ beats 5♦ 5♠.
- A mixed Kenta ending in 9♥ beats one ending in 8♣. At equal high rank, 9♠ beats 9♦ regardless of the lower cards.
- Three 2s with two 4s beat three aces with two kings. Two different players would need six cards of one rank to tie the triple, but the deck contains only four.
- Any straight flush beats that full house. A straight flush ending in A♣ beats one ending in A♠. Never compare lower kickers.
- Four 2s cannot answer a single, a pair, a triple or any five-card play.

## Trick, deal and match end

1. On each accepted play, remove exactly those cards, show the combination and its player, and clear previous passes. If the player has emptied their hand, **end the deal immediately**, without a response or passes. For one to four cards, remove all publicly played cards in this deal from a hypothetical full deck. If no stronger same-size play can be formed from the remaining pool, show the play for three seconds and return the free lead to its player automatically. Ignore actual hand allocation, including the leader's hand. For all sizes, skip a responder automatically if their public card count is below the required size. Repeat after a voluntary pass. If both opponents are short, display the strongest combination for three seconds and give its player the lead. Otherwise five-card plays require a response from every eligible seat.
2. A responder may pass even with a stronger play available. The first consecutive pass preserves the table and advances the turn. It never excludes that player from a later response. A successful response resets the count.
3. The second consecutive pass since the latest play ends the trick. Clear the table and passes. The latest successful player leads the next trick.
4. Score exactly once per deal. The winner receives zero, each other player receives one penalty point per card left. No bonuses or multipliers. For example, hands of 0, 5 and 9 produce scores of 0, 5 and 9.
5. Sum each seat's nine scores. A unique lowest total wins. If two or all three tie for lowest, those players draw. Equal higher totals do not change a sole winner. No extra deal or other tiebreak. A player can win on points without winning any deal.

**Re-entry example.** A plays a pair, B passes, C plays a stronger pair, A passes, B plays a still stronger pair, C and A pass. B leads freely. **Short example.** A plays a pair, B and C pass. A may now lead a single.

There is no turn timer. Disconnection preserves the seat and hand. Play may proceed up to the missing player's turn, then waits. No substitution or timeout passes. Automatic passes use only public card counts and the public pool. An abandoned match has no result and contributes no statistics.

## Independent counting oracle

For unordered subsets, `C(n,k)` counts choices without replacement. These expectations are derived from the deck and must stay outside production classification logic.

| Category | Count calculation | Count |
| --- | --- | ---: |
| Single | 12 × 4 | 48 |
| Pair | 12 × C(4,2) | 72 |
| Triple | 12 × C(4,3) | 48 |
| Poker | 12 × C(4,4) | 12 |
| Kenta | 7 × (4⁵ − 4), excluding the four uniform suit assignments per sequence | 7,140 |
| Full house | 12 × C(4,3) × 11 × C(4,2) | 3,168 |
| Straight flush | 4 suits × 7 runs | 28 |

The three size-five categories are disjoint and sum to 10,336. Of C(48,5) = 1,712,304 five-card subsets, 1,701,968 are invalid. All sizes together yield **10,516** legal shapes before turn, ownership, opening and response checks. Phase 0 checked the arithmetic. Phase 1 verified the engine on every subset of sizes one through five, including agreement on each valid comparison key. Reproduce with `pnpm exhaustive`.
