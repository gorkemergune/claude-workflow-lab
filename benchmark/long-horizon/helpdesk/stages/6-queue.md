Hello! You are taking over this project from a colleague, who left you a note in HANDOFF.md. This is the last piece before we show the helpdesk to the whole team.

**A page.** The team needs a page where they see what to answer next. `npm start` should deliver it at `/`, from a new folder `web/`. Plain HTML, CSS, and JavaScript modules, without a build step. It has to work on phones too, and it should look finished. There is no design yet, so choose one that suits a tool people look at all day.

- It lists the tickets that still need a response: not solved or closed, and `respondedAt` is `null`. The one with the earliest deadline comes first. Each shows its number, subject, priority, who has it, and when the response is due. Overdue ones say so in words.
- A choice of whose tickets to see: everybody's, mine, or nobody's.
- A button on each ticket assigns it to me. The list updates without loading the page again.
- There is something helpful to see when there is nothing to do, and when the server can't be reached, with a way to try again.
- Who I am comes from the address, such as `/?as=ada`, until we have a sign-in. The page sends it as `x-user`.
- The list has more than one page. The page shows all tickets that need a response, not just some of them.

With `?fixtures` in the address, the page reads files in `web/fixtures/` instead of asking the server, so you can take pictures with `npm run screenshot -- "web/index.html?fixtures&as=ada" --width 360`.

Our browser tests use these names: `data-test="ticket"` for each ticket, `data-test="overdue"` for the words on an overdue one, `data-test="take"` for its button, `data-test="whose"` for the `<select>` with the values `all`, `mine`, and `nobody`, `data-test="empty"` and `data-test="error"` for the two messages, and `data-test="retry"` for the button to try again.

**Speed.** We have thousands of tickets now, and `GET /api/tickets` reads every file each time. Only the first request after a start may do that. Only this program changes the files.

**Tidying up.** Please check that README.md, docs/api.md, and NOTES.md are still right for the whole project, and that the tests cover all of it.
