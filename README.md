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

## Caddyfile Snippet - Static Site

```shell
example.net {
        redir https://www.example.net{uri} permanent
}

www.example.net {
        root * /var/www/example-net
        file_server

        encode zstd gzip

        try_files {path} {path}.html {path}/index.html

        header {
                Strict-Transport-Security "max-age=31536000; includeSubDomains; preload"
                X-Content-Type-Options "nosniff"
                X-Frame-Options "DENY"
                Referrer-Policy "strict-origin-when-cross-origin"
        }

        @static {
                path *.css *.js *.png *.jpg *.jpeg *.gif *.svg *.ico *.woff *.woff2
        }
        header @static Cache-Control "public, max-age=31536000"

        @html {
                path *.html
        }
        header @html Cache-Control "public, max-age=300, must-revalidate"
}
```

## Caddyfile Snippet - Reverse Proxy

```shell
none
```
