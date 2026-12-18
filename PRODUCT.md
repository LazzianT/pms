# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

React frontend, Express backend, SQL Server HRIS authentication (`dbo.hris_Employee`).

## Users

Primary users: project team members authenticated by their employee NIP.

## Product Purpose

PMS supports project management. The first requested capability is employee login.

## Capabilities and Constraints

- Login username is `NIP` from `dbo.hris_Employee`.
- Login password is the employee birth date formatted `ddmmyy`, matched against `BirthDate`.
- No additional HRIS status/authorization columns were specified; do not assume them.
- SQL Server connection details must be supplied locally through environment variables.
- The login design follows `referenceImage/login.png`; use provided assets `rawAssets/logo.png` and `rawAssets/imageLogin.png`.
- Birth date is a weak, guessable credential. Do not log or expose it; protect login attempts and use a short-lived secure session.
- Password reset is managed outside PMS via HRIS; no reset workflow or support contact was specified.
