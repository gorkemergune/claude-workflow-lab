# Release candidate 0.1.0-rc.1

**Untested.** No model has run this version. It isn't part of the plugin, isn't installed for anyone, and takes no part in the long-horizon benchmark, which uses version `0.0.0`.

This folder holds only the skills that differ from the plugin:

| Skill | What differs | Why |
| :- | :- | :- |
| `math-check` | The description | It also names code that has to calculate correctly. The skill never loaded in the two runs where it should have |
| `test-strength` | The description | It starts with when to use the skill. The skill loaded in 4 of 6 runs where it should have |

The instructions below the descriptions are the same. The evidence, both texts side by side, and the test that this version has to pass are in [Skill versions](../../docs/SKILL_VERSIONS.md).
