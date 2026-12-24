# Contributing to October at Brandeis

A report about the height of a wall, the sound of a path or a troublesome turn on a particular controller is welcome. English and Chinese are both fine.

## Start with a location

- **Something from the wrong year?** Choose *Historical observation*. Give the feature, the path you approached it from and the closest date you can establish. Separate what you remember from what a dated source shows. A link and a short description are usually enough.
- **A rendering, performance or input problem?** Choose *Player or rendering bug*. Include the release, player, OS, graphics hardware if known, window size, quality, season and steps. For hitches, mention whether this was first arrival, the second pass or a sharp turn.
- **Credit, use or removal?** See [Rights and corrections](DISCLAIMER.md#rights-and-corrections). You can request a private follow-up without posting evidence publicly.

Issue reports and attachments are public. Remove user names, personal paths, faces, location histories, account details and signed links. Do not attach whole console logs, raw scans or other people's photographs. For security concerns, use GitHub's private vulnerability reporting if enabled, or ask for a private channel without exposing details.

## Work on the code

1. Start small. Run `npm test` and `npm run sample` with Node 22.14+ from the root. These need no campus pack. For the whole walk, follow [asset setup](docs/assets.md).
2. Keep each change focused. Use metres in the local frame and seconds or milliseconds with explicit names. Where a shortcut is site-specific, name the assumption. Give generated output a reproducible source and keep data under `work/` until reviewed.
3. Add a minimal failing case when practical. Exercise both interface languages for label changes. For a visual change capture the same camera in both builds plus a short reverse approach. For movement, test interruptions and a controller returning to neutral. See [the testing guide](docs/performance.md).
4. Run `npm test` and `npm run audit`. If changing the Python workshop, run `python -m unittest discover -s pipeline -p "test_*.py"` in its [environment](pipeline/README.md). A new player file must also be reviewed in [desktop/runtime-files.txt](desktop/runtime-files.txt) and the local host.
5. Describe the result, what you measured, what you could not check and how to roll back. If AI tools materially helped, explain how their output was checked. Never send restricted inputs to an external tool.

## Rights and review

Code and documentation contributions must be yours to submit under the [MIT terms](LICENSE). For non-code material, discuss the provenance and intended [asset terms](ASSET-LICENSE.md) with the maintainer first. Keep third-party notices attached. An interesting find on the web is a lead for research, not permission to include the file.

Keep campus packs, captures, point clouds, editor backups, accounts and credentials out of commits, including earlier commits on a branch. Review `git diff --cached` before submitting. The automated guard is deliberately conservative and cannot judge rights or recognize faces.
