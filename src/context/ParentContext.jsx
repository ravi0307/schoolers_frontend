import { createContext, useCallback, useContext, useState, useEffect } from "react";
import { useAuth } from "./AuthContext";
import * as peopleApi from "../api/people";
import { apiErrorMessage } from "../api/client";

const ParentContext = createContext(null);

export function ParentProvider({ children }) {
  const { user } = useAuth();
  const [kids, setKids] = useState([]);
  const [selectedChildId, setSelectedChildId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [leaveRevision, setLeaveRevision] = useState(0);
  const notifyLeaveChanged = useCallback(() => setLeaveRevision((value) => value + 1), []);

  useEffect(() => {
    let active = true;
    setKids([]);
    setSelectedChildId(null);
    if (!user?.linkedPersonId) {
      setLoading(false);
      setError(null);
      return () => { active = false; };
    }
    setLoading(true);
    setError(null);
    peopleApi
      .myChildren()
      .then((data) => {
        if (!active) return;
        setKids(data);
        setSelectedChildId(data[0]?.student_id ?? null);
      })
      .catch((err) => {
        if (active) setError(apiErrorMessage(err));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [user?.linkedPersonId]);

  const selectedChild = kids.find((k) => k.student_id === selectedChildId) || null;

  return (
    <ParentContext.Provider value={{ kids, selectedChild, selectedChildId, setSelectedChildId, loading, error, leaveRevision, notifyLeaveChanged }}>
      {children}
    </ParentContext.Provider>
  );
}

export function useParentContext() {
  const ctx = useContext(ParentContext);
  if (!ctx) throw new Error("useParentContext must be used within ParentProvider");
  return ctx;
}
