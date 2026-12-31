import { createRootRoute, createRoute, createRouter, Link, Outlet } from '@tanstack/react-router'
import { EditorScreen } from './editor/editor-screen'
import { ImportScreen } from './import-screen'
import { listDesigns, loadDesign } from './storage/design-storage'

const rootRoute = createRootRoute({
  component: Outlet,
  notFoundComponent: () => <Message text="There is no page at this address." />,
})

const importRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  // Importing still works in a browser that does not let Nodd store anything.
  loader: () => listDesigns().catch(() => []),
  component: function ImportRoute() {
    return <ImportScreen designs={importRoute.useLoaderData()} />
  },
})

const designRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/design/$designId',
  loader: ({ params }) => loadDesign(params.designId),
  // The editor owns the design once it is open, so an old copy must never be shown again.
  gcTime: 0,
  component: function DesignRoute() {
    const design = designRoute.useLoaderData()
    if (!design) return <Message text="This design is not saved in this browser." />
    return <EditorScreen key={design.id} design={design} />
  },
  errorComponent: () => <Message text="This design could not be opened. Its saved data cannot be read." />,
})

export const router = createRouter({
  routeTree: rootRoute.addChildren([importRoute, designRoute]),
})

declare module '@tanstack/react-router' {
  // Merging into this interface is how the router learns the types of the routes.
  interface Register {
    router: typeof router
  }
}

function Message({ text }: { text: string }) {
  return (
    <main className="flex h-dvh flex-col items-center justify-center gap-3 p-8 text-center">
      <h1 className="text-lg text-balance">{text}</h1>
      <Link to="/" className="font-medium text-nod-ink underline underline-offset-4">
        Go to your designs
      </Link>
    </main>
  )
}
