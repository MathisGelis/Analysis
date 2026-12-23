// src/features/classement/file-classement.ts

import { unALaFois } from "@/common/un-a-la-fois";

/** La table du classement est videe puis reecrite : une seule reecriture a la fois, d'ou qu'elle vienne, sinon les lignes doublent. */
export const fileClassement = unALaFois();
