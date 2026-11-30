-- Board v0.9 JPEG upload cap; preserve private storage and MIME restrictions.
UPDATE storage.buckets SET file_size_limit=500000
WHERE id='aoz-board-v09-private' AND public=false AND file_size_limit=256000 AND allowed_mime_types=ARRAY['image/jpeg']::text[];
