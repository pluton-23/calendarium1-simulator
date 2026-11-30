// Keys are MM-DD-W, where W is 1 for Monday through 7 for Sunday.
// Values are arrays of original YouTube or TikTok video URLs.
export const dateVideos={};

export function videoForLink(link){
  let url;
  try{url=new URL(link);}catch{return null;}
  if(url.protocol!=='https:')return null;
  const host=url.hostname.toLowerCase();
  if(['youtube.com','www.youtube.com','m.youtube.com','youtu.be'].includes(host)){
    const id=host==='youtu.be'?url.pathname.split('/')[1]:
      url.searchParams.get('v')??url.pathname.match(/^\/(?:shorts|embed|live)\/([^/]+)/)?.[1];
    if(/^[\w-]{11}$/.test(id??''))return {name:'YouTube',embed:`https://www.youtube-nocookie.com/embed/${id}`,link:url.href,vertical:url.pathname.startsWith('/shorts/')};
  }
  if(['tiktok.com','www.tiktok.com','m.tiktok.com'].includes(host)){
    const id=url.pathname.match(/\/video\/(\d+)/)?.[1];
    if(id)return {name:'TikTok',embed:`https://www.tiktok.com/player/v1/${id}`,link:url.href,vertical:true};
  }
  if(['vm.tiktok.com','vt.tiktok.com'].includes(host))return {name:'TikTok',link:url.href};
  return null;
}

export function videosForDate({m,d,w}){
  const key=`${String(m).padStart(2,'0')}-${String(d).padStart(2,'0')}-${w}`;
  return (dateVideos[key]??[]).map(videoForLink).filter(Boolean);
}
