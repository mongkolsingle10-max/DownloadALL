# Native Windows SQLite3 (winsqlite3.dll) wrapper with full UTF-8 & parameterized query support

if (-not ([System.Management.Automation.PSTypeName]'SqliteNative').Type) {
    Add-Type -TypeDefinition @"
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Text;

public static class SqliteNative
{
    private const int SQLITE_OK = 0;
    private const int SQLITE_ROW = 100;
    private const int SQLITE_DONE = 101;
    private const int SQLITE_INTEGER = 1;
    private const int SQLITE_FLOAT = 2;
    private const int SQLITE_TEXT = 3;
    private const int SQLITE_BLOB = 4;
    private const int SQLITE_NULL = 5;
    private const int SQLITE_OPEN_READWRITE = 0x00000002;
    private const int SQLITE_OPEN_CREATE = 0x00000004;
    private static readonly IntPtr SQLITE_TRANSIENT = new IntPtr(-1);

    [DllImport("winsqlite3.dll", CallingConvention = CallingConvention.Winapi)]
    private static extern IntPtr sqlite3_libversion();

    [DllImport("winsqlite3.dll", CallingConvention = CallingConvention.Winapi)]
    private static extern int sqlite3_open_v2(byte[] filename, out IntPtr db, int flags, IntPtr vfs);

    [DllImport("winsqlite3.dll", CallingConvention = CallingConvention.Winapi)]
    private static extern int sqlite3_close_v2(IntPtr db);

    [DllImport("winsqlite3.dll", CallingConvention = CallingConvention.Winapi)]
    private static extern int sqlite3_busy_timeout(IntPtr db, int ms);

    [DllImport("winsqlite3.dll", CallingConvention = CallingConvention.Winapi)]
    private static extern IntPtr sqlite3_errmsg(IntPtr db);

    [DllImport("winsqlite3.dll", CallingConvention = CallingConvention.Winapi)]
    private static extern int sqlite3_exec(IntPtr db, byte[] sql, IntPtr cb, IntPtr arg, out IntPtr errmsg);

    [DllImport("winsqlite3.dll", CallingConvention = CallingConvention.Winapi)]
    private static extern void sqlite3_free(IntPtr ptr);

    [DllImport("winsqlite3.dll", CallingConvention = CallingConvention.Winapi)]
    private static extern int sqlite3_prepare_v2(IntPtr db, byte[] sql, int nByte, out IntPtr stmt, IntPtr tail);

    [DllImport("winsqlite3.dll", CallingConvention = CallingConvention.Winapi)]
    private static extern int sqlite3_bind_parameter_index(IntPtr stmt, byte[] name);

    [DllImport("winsqlite3.dll", CallingConvention = CallingConvention.Winapi)]
    private static extern int sqlite3_bind_text(IntPtr stmt, int idx, byte[] val, int nBytes, IntPtr destructor);

    [DllImport("winsqlite3.dll", CallingConvention = CallingConvention.Winapi)]
    private static extern int sqlite3_bind_int64(IntPtr stmt, int idx, long val);

    [DllImport("winsqlite3.dll", CallingConvention = CallingConvention.Winapi)]
    private static extern int sqlite3_bind_double(IntPtr stmt, int idx, double val);

    [DllImport("winsqlite3.dll", CallingConvention = CallingConvention.Winapi)]
    private static extern int sqlite3_bind_null(IntPtr stmt, int idx);

    [DllImport("winsqlite3.dll", CallingConvention = CallingConvention.Winapi)]
    private static extern int sqlite3_step(IntPtr stmt);

    [DllImport("winsqlite3.dll", CallingConvention = CallingConvention.Winapi)]
    private static extern int sqlite3_finalize(IntPtr stmt);

    [DllImport("winsqlite3.dll", CallingConvention = CallingConvention.Winapi)]
    private static extern int sqlite3_changes(IntPtr db);

    [DllImport("winsqlite3.dll", CallingConvention = CallingConvention.Winapi)]
    private static extern int sqlite3_column_count(IntPtr stmt);

    [DllImport("winsqlite3.dll", CallingConvention = CallingConvention.Winapi)]
    private static extern IntPtr sqlite3_column_name(IntPtr stmt, int idx);

    [DllImport("winsqlite3.dll", CallingConvention = CallingConvention.Winapi)]
    private static extern int sqlite3_column_type(IntPtr stmt, int idx);

    [DllImport("winsqlite3.dll", CallingConvention = CallingConvention.Winapi)]
    private static extern long sqlite3_column_int64(IntPtr stmt, int idx);

    [DllImport("winsqlite3.dll", CallingConvention = CallingConvention.Winapi)]
    private static extern double sqlite3_column_double(IntPtr stmt, int idx);

    [DllImport("winsqlite3.dll", CallingConvention = CallingConvention.Winapi)]
    private static extern IntPtr sqlite3_column_text(IntPtr stmt, int idx);

    [DllImport("winsqlite3.dll", CallingConvention = CallingConvention.Winapi)]
    private static extern int sqlite3_column_bytes(IntPtr stmt, int idx);

    private static byte[] ToUtf8Null(string s)
    {
        if (s == null) return new byte[] { 0 };
        byte[] raw = Encoding.UTF8.GetBytes(s);
        byte[] res = new byte[raw.Length + 1];
        Buffer.BlockCopy(raw, 0, res, 0, raw.Length);
        res[raw.Length] = 0;
        return res;
    }

    private static string FromUtf8Ptr(IntPtr ptr, int byteLen)
    {
        if (ptr == IntPtr.Zero) return null;
        if (byteLen <= 0) return string.Empty;
        byte[] buf = new byte[byteLen];
        Marshal.Copy(ptr, buf, 0, byteLen);
        return Encoding.UTF8.GetString(buf);
    }

    private static string FromUtf8NullPtr(IntPtr ptr)
    {
        if (ptr == IntPtr.Zero) return null;
        int len = 0;
        while (Marshal.ReadByte(ptr, len) != 0) len++;
        return FromUtf8Ptr(ptr, len);
    }

    public static string GetVersion()
    {
        return FromUtf8NullPtr(sqlite3_libversion());
    }

    private static IntPtr OpenDb(string dbPath)
    {
        IntPtr db;
        int rc = sqlite3_open_v2(ToUtf8Null(dbPath), out db, SQLITE_OPEN_READWRITE | SQLITE_OPEN_CREATE, IntPtr.Zero);
        if (rc != SQLITE_OK)
        {
            string msg = db != IntPtr.Zero ? FromUtf8NullPtr(sqlite3_errmsg(db)) : ("Error code " + rc);
            if (db != IntPtr.Zero) sqlite3_close_v2(db);
            throw new Exception("SQLite open failed: " + msg);
        }
        sqlite3_busy_timeout(db, 5000);
        IntPtr errPtr;
        sqlite3_exec(db, ToUtf8Null("PRAGMA foreign_keys = ON;"), IntPtr.Zero, IntPtr.Zero, out errPtr);
        if (errPtr != IntPtr.Zero) sqlite3_free(errPtr);
        return db;
    }

    public static void ExecScript(string dbPath, string sqlScript)
    {
        IntPtr db = OpenDb(dbPath);
        try
        {
            IntPtr errPtr;
            int rc = sqlite3_exec(db, ToUtf8Null(sqlScript), IntPtr.Zero, IntPtr.Zero, out errPtr);
            if (rc != SQLITE_OK)
            {
                string msg = errPtr != IntPtr.Zero ? FromUtf8NullPtr(errPtr) : FromUtf8NullPtr(sqlite3_errmsg(db));
                if (errPtr != IntPtr.Zero) sqlite3_free(errPtr);
                throw new Exception("SQLite exec failed: " + msg);
            }
        }
        finally
        {
            sqlite3_close_v2(db);
        }
    }

    private static void BindParameters(IntPtr db, IntPtr stmt, Dictionary<string, object> parameters)
    {
        if (parameters == null) return;
        foreach (var kv in parameters)
        {
            string paramName = kv.Key.StartsWith("@") || kv.Key.StartsWith(":") ? kv.Key : "@" + kv.Key;
            int idx = sqlite3_bind_parameter_index(stmt, ToUtf8Null(paramName));
            if (idx <= 0) continue;

            object val = kv.Value;
            int rc;
            if (val == null || val == DBNull.Value)
            {
                rc = sqlite3_bind_null(stmt, idx);
            }
            else if (val is bool)
            {
                rc = sqlite3_bind_int64(stmt, idx, ((bool)val) ? 1 : 0);
            }
            else if (val is int || val is long || val is short || val is byte)
            {
                rc = sqlite3_bind_int64(stmt, idx, Convert.ToInt64(val));
            }
            else if (val is double || val is float || val is decimal)
            {
                rc = sqlite3_bind_double(stmt, idx, Convert.ToDouble(val));
            }
            else
            {
                byte[] utf8 = Encoding.UTF8.GetBytes(val.ToString());
                rc = sqlite3_bind_text(stmt, idx, utf8, utf8.Length, SQLITE_TRANSIENT);
            }

            if (rc != SQLITE_OK)
            {
                throw new Exception("SQLite bind failed for " + paramName + ": " + FromUtf8NullPtr(sqlite3_errmsg(db)));
            }
        }
    }

    public static int ExecuteNonQuery(string dbPath, string sql, Dictionary<string, object> parameters)
    {
        IntPtr db = OpenDb(dbPath);
        IntPtr stmt = IntPtr.Zero;
        try
        {
            byte[] sqlBytes = Encoding.UTF8.GetBytes(sql);
            int rc = sqlite3_prepare_v2(db, sqlBytes, sqlBytes.Length, out stmt, IntPtr.Zero);
            if (rc != SQLITE_OK)
            {
                throw new Exception("SQLite prepare failed: " + FromUtf8NullPtr(sqlite3_errmsg(db)));
            }

            BindParameters(db, stmt, parameters);

            rc = sqlite3_step(stmt);
            if (rc != SQLITE_DONE && rc != SQLITE_ROW)
            {
                throw new Exception("SQLite step failed: " + FromUtf8NullPtr(sqlite3_errmsg(db)));
            }

            return sqlite3_changes(db);
        }
        finally
        {
            if (stmt != IntPtr.Zero) sqlite3_finalize(stmt);
            sqlite3_close_v2(db);
        }
    }

    public static List<Dictionary<string, object>> Query(string dbPath, string sql, Dictionary<string, object> parameters)
    {
        IntPtr db = OpenDb(dbPath);
        IntPtr stmt = IntPtr.Zero;
        var rows = new List<Dictionary<string, object>>();
        try
        {
            byte[] sqlBytes = Encoding.UTF8.GetBytes(sql);
            int rc = sqlite3_prepare_v2(db, sqlBytes, sqlBytes.Length, out stmt, IntPtr.Zero);
            if (rc != SQLITE_OK)
            {
                throw new Exception("SQLite prepare failed: " + FromUtf8NullPtr(sqlite3_errmsg(db)));
            }

            BindParameters(db, stmt, parameters);

            int colCount = sqlite3_column_count(stmt);
            string[] colNames = new string[colCount];
            for (int i = 0; i < colCount; i++)
            {
                colNames[i] = FromUtf8NullPtr(sqlite3_column_name(stmt, i));
            }

            while ((rc = sqlite3_step(stmt)) == SQLITE_ROW)
            {
                var row = new Dictionary<string, object>();
                for (int i = 0; i < colCount; i++)
                {
                    int colType = sqlite3_column_type(stmt, i);
                    switch (colType)
                    {
                        case SQLITE_INTEGER:
                            row[colNames[i]] = sqlite3_column_int64(stmt, i);
                            break;
                        case SQLITE_FLOAT:
                            row[colNames[i]] = sqlite3_column_double(stmt, i);
                            break;
                        case SQLITE_TEXT:
                            int len = sqlite3_column_bytes(stmt, i);
                            row[colNames[i]] = FromUtf8Ptr(sqlite3_column_text(stmt, i), len);
                            break;
                        case SQLITE_NULL:
                        default:
                            row[colNames[i]] = null;
                            break;
                    }
                }
                rows.Add(row);
            }

            if (rc != SQLITE_DONE)
            {
                throw new Exception("SQLite query failed: " + FromUtf8NullPtr(sqlite3_errmsg(db)));
            }

            return rows;
        }
        finally
        {
            if (stmt != IntPtr.Zero) sqlite3_finalize(stmt);
            sqlite3_close_v2(db);
        }
    }
}
"@
}

function New-SqlParams([hashtable]$Table) {
    $dict = New-Object 'System.Collections.Generic.Dictionary[string,object]'
    if ($null -ne $Table) {
        foreach ($k in $Table.Keys) {
            $dict[$k] = $Table[$k]
        }
    }
    return $dict
}
