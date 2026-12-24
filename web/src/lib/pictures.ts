const plain = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
/** The file name of a picture, without .jpg (realistic) or .svg (drawing). No code: the whole product. */
export const pictureName = (sku: string, code?: string | null) => `${plain(sku)}/${code ? plain(code) : 'product'}`;
