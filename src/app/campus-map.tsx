import Image from "next/image";
import campus from "../../docs/references/Map ESP.jpeg";

type MapPost = { id: string; name: string; mapX: number | null; mapY: number | null };

export function CampusMap({ posts }: { posts: MapPost[] }) {
  const markers = posts.filter((post) => post.mapX !== null && post.mapY !== null);
  return (
    <figure className="campus-map">
      <div className="campus-map-image">
        <Image src={campus} alt="Plan du campus de l’ESP" sizes="(max-width: 640px) 92vw, 640px" />
        {markers.map((post, index) => (
          <span key={post.id} className="campus-map-point" aria-hidden="true"
            style={{ left: post.mapX + "%", top: post.mapY + "%" }}>{index + 1}</span>
        ))}
      </div>
      {markers.length > 0 && (
        <ol className="campus-map-legend">
          {markers.map((post) => <li key={post.id}>{post.name}</li>)}
        </ol>
      )}
    </figure>
  );
}
