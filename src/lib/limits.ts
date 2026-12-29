/** Vercel accepts requests of at most 4.5 MB; on the PC there is room for whole videos. */
export const maxVideoMb = (local: boolean): number => (local ? 50 : 4);
export const MAX_LINKS = 100;
