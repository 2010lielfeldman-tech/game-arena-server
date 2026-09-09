import React, { useEffect, useRef } from 'react';

export default function VideoTile({ stream, muted, mirrored, label, className }) {
  const ref = useRef(null);
  useEffect(() => { if (ref.current) ref.current.srcObject = stream || null; }, [stream]);
  return (
    <div className={className}>
      <video ref={ref} autoPlay playsInline muted={muted} style={mirrored ? { transform: 'scaleX(-1)' } : undefined} />
      {label && <div className="label">{label}</div>}
    </div>
  );
}
