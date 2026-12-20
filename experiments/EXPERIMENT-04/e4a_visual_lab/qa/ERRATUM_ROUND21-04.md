# Erratum — Round21-04 MP4 assets omitted by root .gitignore

- Round21-04 was published and 174/174 files verified, but its commit **did not include the three MP4 files**: main lab video and the two actual clips.
- Root cause (same packaging mistake as Round21-01): repository root `.gitignore` has `*.mp4`; plain `git add experiments/.../e4a_visual_lab` silently skipped them. `checksums.sha256` was tracked but the video binaries were not.
- Local videos always existed and hashes matched. This round now force-adds the three MP4s and adds a local `.gitignore` exception for `deliverables/*.mp4` and `deliverables/clips/*.mp4`.
- **Round21-04 remains as incomplete history. Use corrected Round21-05 for downloads.**
- Verify: `git check-ignore` no longer lists them; `git ls-tree -r HEAD -- .../deliverables | grep mp4` must show main+clips. Remote raw download and sha256 must match `deliverables/checksums.sha256`.
