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

type MapRiddle = {
  id: string;
  label?: string;
  mapX: number | null;
  mapY: number | null;
  solved?: boolean;
};

export function CampusMap({
  posts,
  riddles = [],
  highlightId,
}: {
  posts: MapPost[];
  riddles?: MapRiddle[];
  highlightId?: string | null;
}) {
  const markers = posts.filter((post) => post.mapX !== null && post.mapY !== null);
  const qrMarkers = riddles.filter((riddle) => riddle.mapX !== null && riddle.mapY !== null);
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
        {qrMarkers.map((riddle, index) => {
          const defaultName = `QR ${index + 1}`;
          const title = riddle.label ? `${defaultName} · ${riddle.label}` : riddle.solved ? `${defaultName} (résolu)` : defaultName;
          return (
            <span
              key={`qr-${riddle.id}`}
              className="campus-map-point campus-map-qr"
              data-status={riddle.solved ? "done" : "qr"}
              title={title}
              aria-hidden="true"
              style={{ left: riddle.mapX + "%", top: riddle.mapY + "%" }}
            >
              Q{index + 1}
            </span>
          );
        })}
      </div>
      {markers.length > 0 && (
        <ol className="campus-map-legend">
          {markers.map((post) => <li key={post.id}>{post.name}</li>)}
        </ol>
      )}
      {qrMarkers.length > 0 && (
        <ul className="campus-map-legend campus-map-legend-qr">
          {qrMarkers.map((riddle, index) => (
            <li key={`qr-legend-${riddle.id}`} data-solved={riddle.solved ? "true" : undefined}>
              <span className="campus-map-legend-badge" data-status={riddle.solved ? "done" : "qr"} aria-hidden="true">
                Q{index + 1}
              </span>
              <span>
                {riddle.label ? riddle.label : `QR ${index + 1}`}
                {riddle.solved ? " (résolu)" : ""}
              </span>
            </li>
          ))}
        </ul>
      )}
    </figure>
  );
}
