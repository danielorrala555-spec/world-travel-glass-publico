const urls=new Map();
const pattern=/^demo-media:[0-9a-f-]{36}\.(jpg|png|webp|gif|mp4|webm)$/;
export const isLocalMedia=v=>typeof v==='string'&&pattern.test(v);
export const localMediaUrl=v=>isLocalMedia(v)?(urls.get(v)||''):'';
export const mediaUrls=urls;
