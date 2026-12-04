// @refresh reload
import { createHandler, StartServer } from "@solidjs/start/server";

export default createHandler(() => (
  <StartServer
    document={({ assets, children, scripts }) => (
      <html lang="en">
        <head>
          <meta charset="utf-8" />
          <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
          <link rel="icon" type="image/png" href="/favicon.png" />
          <link rel="apple-touch-icon" href="/favicon.png" />
          {assets}
        </head>
        <body
          style={{
            // NOTE(style):
            //    To avoid flashbanging the user on refresh, we set inline style
            //    because we can't guarantee the tailwind styles will be loaded in time
            // The theme's --color-night-page, written out: this paints before the stylesheet loads.
            "background-color": "#130d20",
          }}
        >
          <div id="app">{children}</div>
          {scripts}
        </body>
      </html>
    )}
  />
));
