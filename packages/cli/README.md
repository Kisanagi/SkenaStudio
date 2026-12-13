# @skena/cli

Command-line runner for **Skena** web (Playwright) and API (REST/SOAP) automation projects.

## Usage

```bash
# Initialize a new project
skena init ./my-project --name "My Project"

# Validate project schema & files
skena validate ./my-project

# Run a test suite with HTML, JUnit XML, JSON reports, Playwright trace & video
skena run "Test Suites/smoke.suite.json" \
  --project ./my-project \
  --browser chromium \
  --profile default \
  --workers 2 \
  --trace \
  --video \
  --report-dir ./Reports/ci
```

## Exit Codes

- `0` — All test cases passed
- `1` — One or more test cases failed
- `2` — Invalid arguments, schema validation error, or runtime error
