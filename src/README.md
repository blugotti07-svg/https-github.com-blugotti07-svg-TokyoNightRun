# Retained gameplay migration references

This directory contains JavaScript gameplay-system source retained temporarily as an offline migration/reference corpus while equivalent native Unreal Engine 5.7 systems are implemented and verified.

There is no game entry point in this directory. The former `main.js` browser entry point has been retired. These modules are not bundled, served, loaded by a WebView, or included in any player-facing application.

The Node regression suite imports selected pure modules to preserve known physics, collision, district-streaming and surface-behavior invariants during migration. The shipping runtime must call the corresponding native Unreal C++/Blueprint systems instead.

Do not restore an HTML entry point, browser build, Electron shell, Capacitor wrapper or browser-hosted release. Remove individual reference modules only after their behavior has been ported and covered by native tests.
