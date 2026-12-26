type PreviewModeBannerProps = {
  path: string;
};

export function PreviewModeBanner({ path }: PreviewModeBannerProps) {
  return (
    <div className="v-preview">
      <p>
        <strong>Draft preview.</strong> You are viewing unpublished or scheduled content.
      </p>
      {/* A plain link: this address turns preview off on the server and then comes back. */}
      <a className="v-link" href={`/api/admin/preview?action=disable&path=${encodeURIComponent(path)}`}>
        Exit preview
      </a>
    </div>
  );
}
