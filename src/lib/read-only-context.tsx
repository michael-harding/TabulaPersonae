import { createContext, useContext, type Accessor } from 'solid-js'

// An accessor rather than a value, so that a page can lock its modules while they are open (a campaign while
// the browser is offline): a Provider's value is read once, when the consumer sets up.
const ReadOnlyContext = createContext<Accessor<boolean>>(() => false)
export const ReadOnlyProvider = ReadOnlyContext.Provider
export const useReadOnly = (): Accessor<boolean> => useContext(ReadOnlyContext)
