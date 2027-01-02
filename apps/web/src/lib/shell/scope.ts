// SPDX-License-Identifier: GPL-3.0-or-later
import { resolve } from '$app/paths';
/** what this app's service worker is for: the address of its root, with the slash at the end */
export const appScope = (): string => new URL(resolve('/'), location.href).href;
