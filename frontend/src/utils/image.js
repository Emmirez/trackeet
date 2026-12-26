// Returns a smaller, compressed version of a Cloudinary image for faster loading.
// Non-Cloudinary URLs are returned unchanged.
export const optimizeImg = (url, width = 500) => {
  if (typeof url !== "string" || !url.includes("res.cloudinary.com") || !url.includes("/upload/")) return url;
  if (/\/upload\/[^/]*(?:w_|q_|f_)/.test(url)) return url; // already optimized
  return url.replace("/upload/", `/upload/f_auto,q_auto,c_limit,w_${width}/`);
};