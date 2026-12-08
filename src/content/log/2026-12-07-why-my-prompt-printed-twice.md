---
title: "why my prompt printed twice"
date: "2026-12-07"
summary: "wrote a shell that does `cd` and `exit` today, then broke it by adding pipes. after a `fork()` my prompt printed twice — the stdout buffer wasn't flushed, so both processes inherited the same pending output. `strace` made it obvious in about ten seconds."
draft: false
---
