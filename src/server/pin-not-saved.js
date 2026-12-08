/**
 * @module A pin or an unpin that the hub did not save. The form that asked for
 * it goes back to its page, which would otherwise look as if it had worked, so
 * the session keeps that it did not until the next page says so, once.
 */

// Where the session keeps that the last pin or unpin was not saved.
const NOT_SAVED_KEY = 'pin-not-saved'

/**
 * What a page says of a pin, named once, so that one test holds the words and
 * the rest name them.
 */
const PIN_MESSAGES = Object.freeze({
  notSaved: 'Your pin was not saved. Try again.'
})

/**
 * Keep, for the next page shown, that a pin or an unpin was not saved.
 *
 * @param {import('@hapi/hapi').Request} request
 * @returns {void}
 */
function rememberPinNotSaved (request) {
  request.yar.set(NOT_SAVED_KEY, true)
}

/**
 * Gives a page the message that a pin or an unpin was not saved, if the
 * session keeps that one was not, and forgets it. The layout shows it above
 * the page's content.
 *
 * It runs after the handler and not, as the side navigation's lists do, before
 * the response: by then the session has been saved, and would keep the message
 * for every page after. The session is only written to when there is a
 * message to forget.
 *
 * @param {import('@hapi/hapi').Request} request
 * @param {import('@hapi/hapi').ResponseToolkit} h
 * @returns {symbol}
 */
function addPinNotSaved (request, h) {
  const { response } = request

  if (response.variety === 'view' && request.yar.get(NOT_SAVED_KEY)) {
    request.yar.clear(NOT_SAVED_KEY)

    response.source.context = {
      ...response.source.context,
      pinNotSaved: PIN_MESSAGES.notSaved
    }
  }

  return h.continue
}

export {
  addPinNotSaved,
  PIN_MESSAGES,
  rememberPinNotSaved
}
