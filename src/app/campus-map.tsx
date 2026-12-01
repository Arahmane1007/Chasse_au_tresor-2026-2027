import Image from "next/image";
import campus from "../../docs/references/Map ESP.jpeg";

type MapPost = {
  id: string;
  name: string;
  mapX: number | null;
  mapY: number | null;
  status?: "available" | "busy";
  completed?: boolean;
};

export function CampusMap({ posts, highlightId }: { posts: MapPost[]; highlightId?: string | null }) {
  const markers = posts.filter((post) => post.mapX !== null && post.mapY !== null);
  return (
    <figure className="campus-map">
      <div className="campus-map-image">
        <Image src={campus} alt="Plan du campus de l’ESP" sizes="(max-width: 820px) 92vw, 640px" loading="eager" />
        {markers.map((post, index) => {
          const pinStatus = post.completed ? "done" : post.status === "busy" ? "busy" : "available";
          return (
            <span
              key={post.id}
              className="campus-map-point"
              data-status={pinStatus}
              data-highlight={highlightId === post.id ? "true" : undefined}
              title={post.name}
              aria-hidden="true"
              style={{ left: post.mapX + "%", top: post.mapY + "%" }}
            >
              {index + 1}
            </span>
          );
        })}
      </div>
      {markers.length > 0 && (
        <ol className="campus-map-legend">
          {markers.map((post) => <li key={post.id}>{post.name}</li>)}
        </ol>
      )}
    </figure>
  );
}
