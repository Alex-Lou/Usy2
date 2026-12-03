package com.memocat.guard;

import javax.naming.NamingException;
import javax.naming.directory.Attribute;
import javax.naming.directory.InitialDirContext;
import java.util.ArrayList;
import java.util.Hashtable;
import java.util.List;

/** Where a domain takes its mail: the MX record with the lowest preference (proton.me → mail.protonmail.ch). */
final class MxLookup {

    private MxLookup() {
    }

    static String of(String domain) throws NamingException {
        Hashtable<String, String> env = new Hashtable<>();
        env.put("java.naming.factory.initial", "com.sun.jndi.dns.DnsContextFactory");
        InitialDirContext dns = new InitialDirContext(env);
        try {
            Attribute mx = dns.getAttributes(domain, new String[] {"MX"}).get("MX");
            List<String> records = new ArrayList<>();
            for (int i = 0; mx != null && i < mx.size(); i++) {
                records.add(String.valueOf(mx.get(i)));
            }
            String best = pick(records);
            return best == null ? domain : best; // no MX: the domain itself takes its mail
        } finally {
            dns.close();
        }
    }

    /** From records such as "10 mail.protonmail.ch.", the host of the lowest preference. */
    static String pick(List<String> records) {
        String best = null;
        int bestPreference = Integer.MAX_VALUE;
        for (String record : records) {
            String[] parts = record.trim().split("\\s+");
            if (parts.length != 2) {
                continue;
            }
            try {
                int preference = Integer.parseInt(parts[0]);
                if (preference < bestPreference) {
                    bestPreference = preference;
                    best = parts[1].endsWith(".") ? parts[1].substring(0, parts[1].length() - 1) : parts[1];
                }
            } catch (NumberFormatException ignored) {
                // not a record
            }
        }
        return best;
    }
}
