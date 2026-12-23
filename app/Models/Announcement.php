<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Announcement extends Model
{
    public const CATEGORIES = [
        'Holy Mass Announcements',
        'Mass Schedule Changes',
        'Parish Activities',
        'Feast Day Celebrations',
        'Baptism Announcements',
        'Wedding Announcements',
        'Funeral Service Information',
        'Recollections & Seminars',
        'Youth Activities',
        'Ministry Meetings',
        'Community Outreach Programs',
        'Emergency Announcements',
        'Other Important Parish Information',
    ];

    public const PUBLICATION_TYPES = [
        'public_bulletin',
        'targeted',
    ];

    protected $fillable = [
        'title',
        'category',
        'content',
        'excerpt',
        'image_path',
        'attachment_path',
        'attachment_name',
        'status',
        'publication_type',
        'is_urgent',
        'is_public',
        'audience_type',
        'target_audience',
        'target_audiences',
        'published_at',
        'expires_at',
        'author_id',
        'author_name',
        'updated_by',
        'updated_by_name',
        'published_by',
        'published_by_name',
    ];

    protected $casts = [
        'is_urgent' => 'boolean',
        'is_public' => 'boolean',
        'target_audiences' => 'array',
        'published_at' => 'datetime',
        'expires_at' => 'datetime',
    ];

    protected static function booted(): void
    {
        static::creating(function (Announcement $announcement) {
            if (empty($announcement->publication_type)) {
                $announcement->publication_type = $announcement->is_public ? 'public_bulletin' : 'targeted';
            } elseif ($announcement->publication_type === 'public_bulletin') {
                $announcement->is_public = true;
            }
        });
    }

    public function author()
    {
        return $this->belongsTo(User::class, 'author_id');
    }

    public function reads()
    {
        return $this->hasMany(AnnouncementRead::class);
    }

    public function scopeCurrentlyPublished($query)
    {
        $now = now();

        return $query->where(function ($q) use ($now) {
            $q->where('status', 'published')
                ->orWhere(function ($sq) use ($now) {
                    $sq->where('status', 'scheduled')
                        ->whereNotNull('published_at')
                        ->where('published_at', '<=', $now);
                });
        })->where(function ($q) use ($now) {
            $q->whereNull('expires_at')
                ->orWhere('expires_at', '>', $now);
        });
    }
}
