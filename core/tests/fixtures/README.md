# Test fixtures

- `hero_summary.json` is the real example response from the Microburbs docs.
- Files ending `.synthetic.json` are placeholders. Their shape is a guess.

After running `make probe`, copy one real response per endpoint from `data/probe/` into
this folder. Delete the synthetic ones. If tests then fail, the parser was wrong, and the
test just saved you from a bad demo.
