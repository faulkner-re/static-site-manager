# FRE Static Site Manager

Manage your Caddy Webserver and Static Website Deployments from a simple GUI.

## Requirements

- Python Flask app on a high number port.
- Minimal dependencies
- Vanilla HTML5, CSS3, and JavaScript
- All JavaScript in a single main.js
- config via ini or yml
- Very basic black, white, and grey design. No frameworks.
- Login Page
- Login can map to local PAM
- Login can map to an account defined in .env file
- Login can support MFA using gr-code totp
- Login method set in config file.
- Single Dashboard
- Buttons to Start, Stop, Reload Caddy Webserver
- Option to view the Caddyfile
- Ability to add and remove domains in the Caddyfile
  - Add Domain
  - Ability to set file_server or reverse_proxy
  - file_server and reverse_proxy will have secure Caddyfile templates to append.
- Small window to show last 10 log lines from a log file defined in a config file
- Small widget to display CPU%, Memory%, and Available Disk Space (GB)
  - Updates every 3 minutes
- Small widget to show the status of the caddy service

