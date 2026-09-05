export interface UserPublicView {
  id: string;
  name: string;
  role: string;
  email?: string;
}

export function toUserPublicView(user: {
  id: string;
  name: string;
  role: string;
}, opts: { includeEmail?: boolean; email?: string } = {}): UserPublicView {
  const view: UserPublicView = {
    id: user.id,
    name: user.name,
    role: String(user.role).toLowerCase(),
  };
  if (opts.includeEmail && opts.email) {
    view.email = opts.email;
  }
  return view;
}
