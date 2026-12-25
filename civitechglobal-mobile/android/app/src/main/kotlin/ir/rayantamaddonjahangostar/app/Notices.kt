package ir.rayantamaddonjahangostar.app

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.job.JobInfo
import android.app.job.JobParameters
import android.app.job.JobScheduler
import android.app.job.JobService
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.os.Build
import androidx.core.app.NotificationCompat
import org.json.JSONObject
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.security.SecureRandom

/**
 * The member's notices while the app is closed.
 *
 * The phone asks our own server every quarter of an hour (the shortest
 * interval Android gives a background job; it stretches it while the phone
 * lies idle) instead of being woken from outside. Every way of waking an
 * Android phone ends at Google's push service, the Iranian resellers'
 * included, and that is refused, missing or cut off for many of the people
 * this app is for. This works wherever the app itself does.
 *
 * It asks with a secret of its own, made here and useless for anything but
 * reading notices (`checkNotices` in the server's push-devices.service.ts),
 * never with the member's session.
 */
internal object Notices {
    const val LINK = "ir.rayantamaddonjahangostar.app.NOTICE_LINK"

    private const val JOB = 1
    private const val CHANNEL = "notices"
    private const val INTERVAL_MS = 15 * 60 * 1000L

    /** The open app shows its own inbox; a notice over it would say it twice. */
    @Volatile
    var appVisible = false

    /** Outside Android's backups: the secret must not wake up on another phone. */
    private fun file(context: Context) = File(context.noBackupFilesDir, "notices.json")

    @Synchronized
    private fun read(context: Context): JSONObject =
        runCatching { JSONObject(file(context).readText()) }.getOrDefault(JSONObject())

    @Synchronized
    private fun update(context: Context, change: JSONObject.() -> Unit) {
        val next = read(context).apply(change)
        val draft = File(context.noBackupFilesDir, "notices.json.new")
        draft.writeText(next.toString())
        // In one move, so a phone that dies here keeps the old one whole.
        draft.renameTo(file(context))
    }

    fun token(context: Context): String {
        read(context).optString("token").takeIf { it.isNotEmpty() }?.let { return it }
        val made = ByteArray(32).also { SecureRandom().nextBytes(it) }
            .joinToString("") { "%02x".format(java.util.Locale.ROOT, it) }
        update(context) { put("token", made) }
        return made
    }

    /** Starts asking. Safe to repeat: a job already waiting keeps its turn. */
    fun start(context: Context, api: String, channel: String) {
        update(context) {
            put("api", api)
            put("channel", channel)
        }
        val jobs = context.getSystemService(JobScheduler::class.java)
        if (jobs.getPendingJob(JOB) != null) return
        jobs.schedule(
            JobInfo.Builder(JOB, ComponentName(context, NoticeJob::class.java))
                .setPeriodic(INTERVAL_MS)
                .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
                .setPersisted(true)
                .build(),
        )
    }

    /** Signed out: asks nothing, keeps nothing, and takes back what it showed. */
    @Synchronized
    fun stop(context: Context) {
        context.getSystemService(JobScheduler::class.java).cancel(JOB)
        file(context).delete()
        context.getSystemService(NotificationManager::class.java).cancelAll()
    }

    /** One question. Blocks: never on the main thread. */
    fun check(context: Context) {
        val state = read(context)
        val token = state.optString("token")
        val api = state.optString("api")
        if (token.isEmpty() || api.isEmpty() || appVisible) return
        // Switched off in the phone's settings: nothing to ask for.
        if (!context.getSystemService(NotificationManager::class.java).areNotificationsEnabled()) return

        val connection = URL("$api/push/check").openConnection() as HttpURLConnection
        try {
            connection.requestMethod = "POST"
            connection.connectTimeout = 15_000
            connection.readTimeout = 15_000
            connection.doOutput = true
            connection.setRequestProperty("Content-Type", "application/json")
            val question = JSONObject().put("token", token)
            state.optString("cursor").takeIf { it.isNotEmpty() }?.let { question.put("since", it) }
            connection.outputStream.use { it.write(question.toString().toByteArray()) }

            when (connection.responseCode) {
                200 -> {
                    val data = JSONObject(connection.inputStream.bufferedReader().use { it.readText() })
                        .getJSONObject("data")
                    synchronized(this) {
                        // Signed out, or somebody else signed in, while this was on its way.
                        if (read(context).optString("token") != token) return
                        val items = data.getJSONArray("items")
                        for (i in 0 until items.length()) show(context, items.getJSONObject(i), state.optString("channel"))
                        update(context) { put("cursor", data.getString("cursor")) }
                    }
                }
                // Nobody is signed in on this phone any more, as far as the
                // server knows. The app starts it again if that is wrong.
                404 -> context.getSystemService(JobScheduler::class.java).cancel(JOB)
            }
        } finally {
            connection.disconnect()
        }
    }

    private fun show(context: Context, item: JSONObject, channelName: String) {
        val manager = context.getSystemService(NotificationManager::class.java)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            manager.createNotificationChannel(
                NotificationChannel(CHANNEL, channelName.ifEmpty { "Notifications" }, NotificationManager.IMPORTANCE_DEFAULT),
            )
        }
        val id = item.getString("id")
        val open = Intent(context, MainActivity::class.java)
            // An action of its own, so each notice's tap keeps its own link.
            .setAction("$LINK.$id")
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
            .putExtra(LINK, if (item.isNull("link")) "/dashboard/notifications" else item.getString("link"))
        val tap = PendingIntent.getActivity(
            context,
            0,
            open,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
        val body = item.getString("body")
        manager.notify(
            id,
            1,
            NotificationCompat.Builder(context, CHANNEL)
                .setSmallIcon(R.drawable.ic_notice)
                .setContentTitle(item.getString("title"))
                .setContentText(body)
                .setStyle(NotificationCompat.BigTextStyle().bigText(body))
                .setContentIntent(tap)
                .setAutoCancel(true)
                // On a locked phone, only that there is something.
                .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
                .build(),
        )
    }
}

class NoticeJob : JobService() {
    override fun onStartJob(params: JobParameters): Boolean {
        Thread {
            // Offline, or the server is away: the next turn asks again.
            runCatching { Notices.check(applicationContext) }
            jobFinished(params, false)
        }.start()
        return true
    }

    override fun onStopJob(params: JobParameters) = false
}
